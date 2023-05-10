import {BrowserWindow, IpcMainInvokeEvent, app, dialog, ipcMain, session} from "electron";
import * as os from "node:os";
import * as fs from "node:fs";
import * as path from "node:path";
import * as readline from "node:readline/promises";
import {join} from "path";
import workerpool from "workerpool";
import type {GlobalResult, Image, ModuleGraph, Result} from "~shared/types";

const image_cache = new Map<number, Image>();
const ssim_cache = new Map<string, number>();
let parseResult = {} as Result;
let mainWindow: BrowserWindow;

const pool_lp = workerpool.pool(`${__dirname}/workers/logparser.js`, {
  maxWorkers: os.availableParallelism(),
  workerType: "process"
});
const pool_i = workerpool.pool(`${__dirname}/workers/image.js`, {
  minWorkers: 4,
  maxWorkers: os.availableParallelism(),
  workerType: "process"
});

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1920,
    height: 1080,
    webPreferences: {
      preload: join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  if (process.env.NODE_ENV === "development") {
    const rendererPort = process.argv[2];
    mainWindow.loadURL(`http://localhost:${rendererPort}`);
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.loadFile(join(app.getAppPath(), "renderer", "index.html"));
  }
}

app.whenReady().then(() => {
  ipcMain.handle("dialog:openDirectory", handleDirOpen);
  ipcMain.handle("dialog:saveFile", handleSaveFile);
  ipcMain.handle("checkDataDir", checkDataDir);
  ipcMain.handle("loadData", loadData);
  ipcMain.handle("getGlobalData", getGlobalData);
  ipcMain.handle("getSsim", getSsim);
  ipcMain.handle("loadFrame", loadFrame);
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
      "'frame';'type';'parent';'name';'comment';'global_index';'frame_index';'api';'start';'total_time';'self_time'";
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
  const csv_file = directory_content.filter(file => file.endsWith("_st.csv"))![0];

  const promises: workerpool.Promise<void, any>[] = [];

  const pool_lp_parse = pool_lp.exec("parse", [path.join(directory, csv_file)]).then((lines: Result) => {
    parseResult = lines;
  });
  promises.push(pool_lp_parse);

  directory_content
    .filter(file => file.endsWith(".png"))
    .map(image_name => {
      const full_path = path.join(directory, image_name);
      const key = parseInt(path.parse(image_name).name);
      const pool_i_load = pool_i.exec("load", [full_path]).then((val: Image) => {
        image_cache.set(key, val);
      });
      promises.push(pool_i_load);
    });

  await Promise.all(promises).then(() => console.timeEnd("loadData"));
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
  const first_image = image_cache.get(getEventForFrame(first));
  const second_image = image_cache.get(getEventForFrame(second));
  return pool_i.exec("ssim", [first_image, second_image]).then(result => {
    ssim_cache.set(cache_key, result);
    return result;
  });
}

async function loadFrame(event: IpcMainInvokeEvent, frame: number): Promise<ModuleGraph> {
  const graph_definition = await openGraph(122);
  const ev = getEventForFrame(frame);
  return {
    event: parseResult.events.find(e => e.frame === ev)!,
    calls: [],
    modules: [],
    self_time_max: 100.0,
    self_time_min: 1.0,
    screenshot: ev
  };
}

async function openGraph(frame: number): Promise<string> {
  const image = image_cache.get(frame)!;
  return image.data.compressedText!["MegaMol project"];
}

function getEventForFrame(frame: number): number {
  const available_events = Array.from(image_cache.keys()).sort((a, b) => a - b);
  let f = available_events[0];
  let last = f;

  for (const e of available_events) {
    if (e === frame) {
      f = e;
      break;
    }

    if (e > frame) {
      f = last;
      break;
    }

    if (e < frame) {
      last = e;
    }
  }

  return f;
}
