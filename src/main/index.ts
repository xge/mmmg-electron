import * as d3 from "d3";
import {BrowserWindow, IpcMainInvokeEvent, app, shell, dialog, ipcMain} from "electron";
import {electronApp, optimizer, is} from "@electron-toolkit/utils";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import * as readline from "node:readline/promises";
import workerpool from "workerpool";
import add_selftime from "@build/add_selftime.py?asset";
import type {
  Annotations,
  CheckResult,
  GlobalResult,
  GraphDiff,
  History,
  HistoryFrame,
  Image,
  Metric,
  ModuleGraph,
  PerfLogRow,
  Result
} from "@types";
import Graph from "./graph";
import type {load, ssim} from "./workers/image";
import type {parse} from "./workers/logparser";

const screenshots = new Map<number, Image>();
const ssim_cache = new Map<string, number>();
let parseResult = {} as Result;

const pool_lp = workerpool.pool(path.resolve(__dirname, "./logparser.js"), {
  maxWorkers: 1,
  workerType: "process"
});
const pool_i = workerpool.pool(path.resolve(__dirname, "./image.js"), {
  maxWorkers: os.availableParallelism(),
  workerType: "process"
});

let mainWindow;
function createWindow(): void {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "../preload/index.js"),
      sandbox: false
    }
  });

  mainWindow.on("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.webContents.setWindowOpenHandler(details => {
    shell.openExternal(details.url);
    return {action: "deny"};
  });

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env["ELECTRON_RENDERER_URL"]) {
    mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
  } else {
    mainWindow.loadFile(path.join(__dirname, "../renderer/index.html"));
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId("de.hagen-tarner.mmmg");

  ipcMain.handle("checkDataDir", checkDataDir);
  ipcMain.handle("loadData", loadData);
  ipcMain.handle("getGlobalData", getGlobalData);
  ipcMain.handle("getSsim", getSsim);
  ipcMain.handle("loadFrameData", loadFrameData);
  ipcMain.handle("getImg", getImg);
  ipcMain.handle("getHistory", getHistory);
  ipcMain.handle("getDiff", getDiff);
  ipcMain.handle("dialog:openDirectory", handleDirOpen);
  ipcMain.handle("dialog:saveTransformerScript", handleSaveTransformerScript);
  ipcMain.handle("dialog:saveSession", handleSaveSession);
  ipcMain.handle("dialog:loadSession", handleLoadSession);
  console.debug(`Available cores for threads to spawn: ${os.availableParallelism()}`);

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on("browser-window-created", (_, window) => {
    optimizer.watchWindowShortcuts(window);
  });

  createWindow();

  app.on("activate", function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

async function handleSaveTransformerScript(): Promise<void> {
  const {canceled, filePath} = await dialog.showSaveDialog(mainWindow, {
    filters: [{name: "Python file", extensions: ["py"]}]
  });
  if (!canceled) {
    const content = await fs.promises.readFile(add_selftime);
    await fs.promises.writeFile(filePath!, content, "utf-8");
  }
}

async function handleSaveSession(_event: IpcMainInvokeEvent, annotations: string): Promise<void> {
  const {canceled, filePath} = await dialog.showSaveDialog(mainWindow, {
    filters: [{name: "JSON file", extensions: ["json"]}]
  });
  if (!canceled) {
    await fs.promises.writeFile(filePath!, JSON.stringify(JSON.parse(annotations), null, 4), "utf-8");
  }
}

async function handleLoadSession(): Promise<Annotations | void> {
  const {canceled, filePaths} = await dialog.showOpenDialog({
    filters: [{name: "JSON file", extensions: ["json"]}],
    properties: ["openFile"]
  });
  if (!canceled) {
    const fileContent = await fs.promises.readFile(filePaths[0], {encoding: "utf-8"});
    return JSON.parse(fileContent) as Annotations;
  }
}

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

async function handleDirOpen(): Promise<string> {
  const {canceled, filePaths} = await dialog.showOpenDialog({properties: ["openDirectory"]});
  if (canceled) {
    return "";
  } else {
    return filePaths[0];
  }
}

async function checkDataDir(_event: IpcMainInvokeEvent, directory: string): Promise<CheckResult> {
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
    const missing: string[] = [];
    const required =
      "'frame';'type';'parent';'name';'comment';'global_index';'frame_index';'api';'start';'total_time';'self_time'";
    const expect = required.split(";");
    expect.forEach(e => {
      if (!headers.split(";").includes(e)) {
        missing.push(e);
      }
    });
    perf_log_headers = missing.length === 0;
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

async function loadData(_event: IpcMainInvokeEvent, directory: string): Promise<void> {
  screenshots.clear();
  ssim_cache.clear();
  parseResult = {} as Result;

  console.time("loadData");
  const directory_content = await fs.promises.readdir(directory);

  const promises: workerpool.Promise<void, typeof load>[] = [];
  directory_content
    .filter(file => file.endsWith(".png"))
    .forEach(filename => {
      const i = pool_i.exec<typeof load>("load", [path.join(directory, filename)]).then(img => {
        screenshots.set(img.frame, img);
        console.debug(`Image ${img.path} contains frame ${img.frame}.`);
      });
      promises.push(i);
    });
  await Promise.allSettled(promises);

  const csv_file = directory_content.filter(file => file.endsWith("_st.csv"))![0];
  return pool_lp
    .exec<typeof parse>("parse", [path.join(directory, csv_file)])
    .then(async lines => {
      parseResult = await lines;
    })
    .then(() => console.timeEnd("loadData"));
}

async function getGlobalData(): Promise<GlobalResult> {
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
  return pool_i.exec<typeof ssim>("ssim", [first_p, second_p]).then(result => {
    console.timeEnd(`ssim: ${cache_key}`);
    const ssim_val = result;
    ssim_cache.set(cache_key, ssim_val);
    return result;
  });
}

async function loadFrameData(_event: IpcMainInvokeEvent, frame: number, metric: Metric): Promise<ModuleGraph> {
  console.time(`Get frame data for f${frame}`);
  const ev = getEventForFrame(frame);
  const ss = getScreenshotForFrame(frame);
  console.log(`Frame ${frame} is mapped to event ${ev} and contains screenshot ${ss}.`);
  const img = screenshots.get(ss)!;
  const g = new Graph(img.graph_definition);
  const mg = g.asModuleGraph({frame: frame, perf_log: parseResult.perf_log, metric: metric});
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
  if (stack.includes(needle)) {
    // Needle is in stack: no need to search
    return needle;
  } else if (stack.at(-1)! < needle) {
    // Needle is bigger than last stack element: return last stack element
    return stack.at(-1)!;
  } else {
    // Manually find closest element before Needle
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
        continue;
      }
    }

    return f;
  }
}

async function getImg(_event: IpcMainInvokeEvent, frame: number, fullscreen = false): Promise<Image> {
  const ev = getScreenshotForFrame(frame);
  const img = screenshots.get(ev)!;
  if (fullscreen) {
    return pool_i.exec<typeof load>("load", [img.path, true]).then(img => {
      return img;
    });
  } else {
    return img;
  }
}

async function getHistory(_event: IpcMainInvokeEvent, parent: string, frame: number): Promise<History> {
  if (frame === -1) {
    return {} as History;
  }

  const timerLabel = `Get History for ${parent}.`;
  console.time(timerLabel);
  const historySize = 90;
  const start = Math.max(frame - historySize, 0);
  const includedFrames = parseResult.perf_log.map(row => row.frame);
  const maxIncludedFrame: number = includedFrames[includedFrames.length - 1];
  const end = Math.min(frame + historySize, maxIncludedFrame);
  const result = parseResult.perf_log.filter(row => row.parent === parent && row.frame > start && row.frame <= end);
  // api, name, frame, self_time
  const d3r = d3.group(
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
        const total_times = rows.map(r => r.total_time);
        const frame_indices = Array.from(new Set(rows.map(r => r.frame_index)));
        frames.push({
          api: api,
          name: name,
          frame: frame,
          frame_indices: frame_indices,
          self_time: self_times,
          total_time: total_times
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
  console.timeEnd(timerLabel);
  return h;
}

async function getDiff(event: IpcMainInvokeEvent, first: number, second: number, metric: Metric): Promise<GraphDiff> {
  const ssim_val = await getSsim(event, first, second);
  const first_i = screenshots.get(getScreenshotForFrame(first))!;
  const second_i = screenshots.get(getScreenshotForFrame(second))!;
  const first_g = new Graph(first_i.graph_definition);
  const first_mg = first_g.asModuleGraph({
    frame: first,
    perf_log: parseResult.perf_log,
    metric: metric
  });
  const second_g = new Graph(second_i.graph_definition);
  const second_mg = second_g.asModuleGraph({
    frame: second,
    perf_log: parseResult.perf_log,
    metric
  });
  const supergraph = Graph.diff(first, first_mg, second, second_mg, parseResult.perf_log);
  return {
    supergraph: supergraph,
    ssim: ssim_val
  };
}
