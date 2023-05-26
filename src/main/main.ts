import * as Splashscreen from "@trodi/electron-splashscreen";
import {BrowserWindow, IpcMainInvokeEvent, app, dialog, ipcMain, session} from "electron";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as readline from "node:readline/promises";
import workerpool from "workerpool";
import type {
  CallDiff,
  GlobalResult,
  GraphDiff,
  History,
  HistoryFrame,
  Module,
  ModuleDiff,
  ModuleGraph,
  ModuleGraphCall,
  ModuleParamDiff,
  PerfLogRow,
  Result
} from "~shared/types";
import Graph from "./graph";
import {group, max, median, min} from "./utils/group";
import {load, ssim} from "./workers/image";
import type {parse} from "./workers/logparser";

const screenshots = new Map<number, string>();
const ssim_cache = new Map<string, number>();
let parseResult = {} as Result;
let mainWindow: BrowserWindow;

const pool_lp = workerpool.pool(`${__dirname}/workers/logparser.js`, {
  maxWorkers: 1,
  workerType: "process"
});
const pool_i = workerpool.pool(`${__dirname}/workers/image.js`, {
  maxWorkers: 4,
  workerType: "process"
});

function createWindow(): void {
  const mainOpts: Electron.BrowserWindowConstructorOptions = {
    width: 1920,
    height: 1080,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true
    }
  };
  const config: Splashscreen.Config = {
    windowOpts: mainOpts,
    templateUrl: `${__dirname}/static/splash-screen.html`,
    splashScreenOpts: {
      width: 450,
      height: 150
    }
  };
  mainWindow = Splashscreen.initSplashScreen(config);

  if (process.env.NODE_ENV === "development") {
    const rendererPort = process.argv[2];
    mainWindow.loadURL(`http://localhost:${rendererPort}`);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(path.join(app.getAppPath(), "renderer", "index.html"));
  }
}

app.whenReady().then(() => {
  ipcMain.handle("dialog:openDirectory", handleDirOpen);
  ipcMain.handle("dialog:saveFile", handleSaveFile);
  ipcMain.handle("checkDataDir", checkDataDir);
  ipcMain.handle("loadData", loadData);
  ipcMain.handle("getGlobalData", getGlobalData);
  ipcMain.handle("getSsim", getSsim);
  ipcMain.handle("loadFrameData", loadFrameData);
  ipcMain.handle("getImg", getImg);
  ipcMain.handle("getHistory", getHistory);
  ipcMain.handle("getDiff", getDiff);
  console.debug(`Available cores for threads to spawn: ${os.availableParallelism()}`);
  createWindow();

  if (process.env.NODE_ENV === "production") {
    session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
      callback({
        responseHeaders: {
          ...details.responseHeaders,
          "Content-Security-Policy": ["script-src 'self'"]
        }
      });
    });
  }

  app.on("activate", function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", function () {
  if (process.platform !== "darwin") app.quit();
});

async function getFirstLine(pathToFile: string): Promise<string> {
  const readable = fs.createReadStream(pathToFile);
  const reader = readline.createInterface({input: readable});
  const line = await new Promise(resolve => {
    reader.on("line", line => {
      reader.close();
      resolve(line);
    });
  });
  readable.close();
  return line as string;
}

export async function handleDirOpen() {
  const {canceled, filePaths} = await dialog.showOpenDialog({properties: ["openDirectory"]});
  if (canceled) {
    return "";
  } else {
    return filePaths[0];
  }
}

export async function handleSaveFile() {
  const {canceled, filePath} = await dialog.showSaveDialog(mainWindow, {
    filters: [{name: "Python file", extensions: ["py"]}]
  });
  if (!canceled) {
    const content = await fs.promises.readFile("src/main/static/add_selftime.py");
    await fs.promises.writeFile(filePath!, content, "utf-8");
  }
}

async function checkDataDir(event: IpcMainInvokeEvent, directory: string) {
  const files = await fs.promises.readdir(directory);

  // check if path contains an annotated performance log.
  // Checks for a file ending in `_st.csv`.
  let perf_log_st_check = false;
  const perf_log_st = files.filter(file => file.endsWith("_st.csv"));
  if (perf_log_st.length === 1) {
    perf_log_st_check = true;
  }

  // Check columns in csv file
  let perf_log_headers = false;
  if (perf_log_st_check) {
    const headers = await getFirstLine(path.join(directory, perf_log_st[0]));
    const expect =
      "'frame';'type';'parent';'name';'comment';'global_index';'frame_index';'api';'start';'total_time';'self_time';'self_time_scaled';'total_time_scaled'";
    perf_log_headers = headers === expect;
  }

  // Check if directory contains images
  let screenshots_check = false;
  const screenshots = files.filter(file => file.endsWith(".png"));
  screenshots_check = screenshots.length > 0;

  return {
    perf_log_st_check: perf_log_st_check,
    perf_log_headers: perf_log_headers,
    screenshots_check: screenshots_check
  };
}

async function loadData(event: IpcMainInvokeEvent, directory: string) {
  console.time("loadData");
  const directory_content = await fs.promises.readdir(directory);

  directory_content
    .filter(file => file.endsWith(".png"))
    .forEach(filename => {
      const key = parseInt(path.parse(filename).name);
      const val = path.join(directory, filename);
      screenshots.set(key, val);
    });

  const csv_file = directory_content.filter(file => file.endsWith("_st.csv"))![0];
  return pool_lp
    .exec<typeof parse>("parse", [path.join(directory, csv_file)])
    .then(async lines => {
      parseResult = await lines;
    })
    .then(() => console.timeEnd("loadData"));
}

function getGlobalData(): GlobalResult {
  return parseResult.global_log;
}

async function getSsim(event: IpcMainInvokeEvent, first: number, second: number): Promise<number> {
  // We hit the diagonal
  if (first === second) {
    return 1.0;
  }

  // We hit below the diagonal: swap params
  if (first > second) {
    return getSsim(event, second, first);
  }

  // Check for cache hit
  const cache_key = `${first}x${second}`;
  if (ssim_cache.has(cache_key)) {
    return ssim_cache.get(cache_key)!;
  }

  // If we reach this point, we actually have to calculate the ssim
  console.time(`ssim: ${cache_key}`);
  const first_p = screenshots.get(getScreenshotForFrame(first))!;
  const second_p = screenshots.get(getScreenshotForFrame(second))!;
  return pool_i.exec<typeof ssim>("ssim", [first_p, second_p]).then(async result => {
    console.timeEnd(`ssim: ${cache_key}`);
    const ssim_val = await result;
    ssim_cache.set(cache_key, ssim_val);
    return result;
  });
}

async function loadFrameData(event: IpcMainInvokeEvent, frame: number): Promise<ModuleGraph> {
  console.time(`Get frame data for f${frame}`);
  const ev = getEventForFrame(frame);
  const ss = getScreenshotForFrame(frame);
  console.log(`Frame ${frame} is mapped to event ${ev} and contains screenshot ${ss}.`);
  const img = await pool_i.exec<typeof load>("load", [screenshots.get(ss)!]);
  const g = new Graph(img.graph_definition);
  const mg = g.asModuleGraph(true, {frame: frame, history_size: 30, perf_log: parseResult.perf_log, threshold: 0.0});

  // const ev = getEventForScreenshot(ss);
  const e = parseResult.events.find(event => event.frame === ev);
  mg.event = e;

  console.timeEnd(`Get frame data for f${frame}`);
  return mg;
}

function getEventForFrame(screenshot_key: number): number {
  const available_events = parseResult.events.map(e => e.frame).sort((a, b) => a - b);
  return findClosestBefore(screenshot_key, available_events);
}

function getScreenshotForFrame(frame: number): number {
  const available_screenshots = Array.from(screenshots.keys()).sort((a, b) => a - b);
  return findClosestBefore(frame, available_screenshots);
}

function findClosestBefore(needle: number, stack: number[]): number {
  let f = stack[0];
  let last = f;

  for (const e of stack) {
    if (e === needle) {
      f = e;
      break;
    }

    if (e > needle) {
      f = last;
      break;
    }

    if (e < needle) {
      last = e;
    }
  }

  return f;
}

async function getImg(event: IpcMainInvokeEvent, frame: number): Promise<string> {
  const ev = getScreenshotForFrame(frame);
  const img = await pool_i.exec<typeof load>("load", [screenshots.get(ev)!]);
  return img.b64;
}

async function getHistory(
  event: IpcMainInvokeEvent,
  parent: string,
  frame: number,
  historySize: number = 30
): Promise<History> {
  const start = Math.max(frame - historySize, 0);
  const includedFrames = parseResult.perf_log.map(row => row.frame);
  const maxIncludedFrame: number = includedFrames[includedFrames.length - 1];
  const end = Math.min(frame + historySize, maxIncludedFrame);
  const result = parseResult.perf_log.filter(row => row.parent === parent && row.frame > start && row.frame <= end);
  // api, name, frame, self_time
  const d3r = group(
    result,
    (d: PerfLogRow) => d.api,
    (d: PerfLogRow) => d.name,
    (d: PerfLogRow) => d.frame
  );

  const frames: HistoryFrame[] = [];
  for (const api of d3r.keys()) {
    for (const name of d3r.get(api)!.keys()) {
      for (const frame of d3r.get(api)!.get(name)!.keys()) {
        const rows: PerfLogRow[] = d3r.get(api)!.get(name)!.get(frame)!;
        const self_times = rows.map(r => r.self_time);
        const frame_indices = Array.from(new Set(rows.map(r => r.frame_index)));
        frames.push({
          api: api,
          name: name,
          frame: frame,
          frame_indices: frame_indices,
          st_min: min(self_times)!,
          st_median: median(self_times)!,
          st_max: max(self_times)!
        });
      }
    }
  }

  const apis = Array.from(new Set(result.map(row => row.api)));
  const callbacks = Array.from(new Set(result.map(row => row.name)));
  const h = {
    parent: parent,
    start: start,
    end: end,
    apis: apis,
    callbacks: callbacks,
    frames: frames
  };
  return h;
}

function getCallDiff(first: ModuleGraphCall[], second: ModuleGraphCall[]): CallDiff[] {
  const result = [] as CallDiff[];
  first.forEach(call => {
    const included = second.map(c => c.parent).includes(call.parent);
    if (included) {
      result.push({call: call, deleted: false, delta: 0.0});
    } else {
      result.push({call: call, deleted: true, delta: 0.0});
    }
  });
  return result;
}

function getModDiff(first: Module[], second: Module[]): ModuleDiff[] {
  const result = [] as ModuleDiff[];
  first.forEach(mod => {
    const included = second.map(m => m.name).includes(mod.name);
    if (included) {
      const parameterChanges: ModuleParamDiff[] = [];

      // Create a map of current parameter values
      const currentValues = new Map<string, string>();

      // Parameters can be nested
      Object.entries(mod.parameters).forEach(([key, val]) => {
        if (typeof val === "string") {
          currentValues.set(key, val);
        } else if (typeof val === "object") {
          Object.entries(val).forEach(([subkey, subval]) => {
            currentValues.set(`${key}::${subkey}`, subval);
          });
        }
      });
      // find changed parameters
      const secondMod = second.filter(m => m.name === mod.name)[0];
      Object.entries(secondMod.parameters).forEach(([key, val]) => {
        if (typeof val === "string") {
          const oldValue = currentValues.get(key)!;
          if (oldValue !== val) {
            parameterChanges.push({
              name: key,
              oldValue: oldValue,
              newValue: val
            });
          }
        } else if (typeof val === "object") {
          Object.entries(val).forEach(([subkey, subval]) => {
            const oldValue = currentValues.get(`${key}::${subkey}`)!;
            if (oldValue !== subval) {
              parameterChanges.push({
                name: `${key}::${subkey}`,
                oldValue: oldValue,
                newValue: subval
              });
            }
          });
        }
      });
      result.push({name: mod.name, deleted: false, parameterChanges: parameterChanges});
    } else {
      result.push({name: mod.name, deleted: true, parameterChanges: []});
    }
  });
  return result;
}

async function getDiff(event: IpcMainInvokeEvent, first: number, second: number): Promise<GraphDiff> {
  const ssim_val = await getSsim(event, first, second);
  const first_p = screenshots.get(getScreenshotForFrame(first))!;
  const second_p = screenshots.get(getScreenshotForFrame(second))!;
  return Promise.all([pool_i.exec<typeof load>("load", [first_p]), pool_i.exec<typeof load>("load", [second_p])]).then(
    ([first_i, second_i]) => {
      const first_g = new Graph(first_i.graph_definition).asModuleGraph();
      // create json export
      const first_g_export = new Graph(first_i.graph_definition);
      const first_g_export_mg = first_g_export.asModuleGraph(true, {
        frame: first,
        history_size: 1,
        perf_log: parseResult.perf_log,
        threshold: 0.0
      });
      fs.writeFile("first_g.json", JSON.stringify(first_g_export_mg, undefined, 4), err => console.log(err));

      const second_g = new Graph(second_i.graph_definition).asModuleGraph();
      // create json export
      const second_g_export = new Graph(second_i.graph_definition);
      const second_g_export_mg = second_g_export.asModuleGraph(true, {
        frame: second,
        history_size: 1,
        perf_log: parseResult.perf_log,
        threshold: 0.0
      });
      fs.writeFile("second_g.json", JSON.stringify(second_g_export_mg, undefined, 4), err => console.log(err));

      const calldiff = getCallDiff(first_g.calls, second_g.calls);
      const moddiff = getModDiff(first_g.modules, second_g.modules);

      return {
        first: first_g,
        second: second_g,
        diff: {
          calls: calldiff,
          modules: moddiff
        },
        ssim: ssim_val
      };
    }
  );
}
