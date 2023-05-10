import {app, BrowserWindow, ipcMain, session, dialog, IpcMainInvokeEvent} from "electron";
import {join} from "path";
import * as fs from "node:fs";
import * as path from "node:path";
import * as readline from "node:readline/promises";
import * as png from "@vivaxy/png";
import type {LogParser} from "./workers/logparser";
import type {GlobalResult, Result, ImageB64} from "~shared/types";
import {Worker} from "node:worker_threads";
import * as Comlink from "comlink";
import NodeEndpoint from "comlink/dist/umd/node-adapter";
import {ImageLoader} from "./workers/image";

const image_cache = new Map<number, ImageB64>();
let parseResult = {} as Result;
let mainWindow: BrowserWindow;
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
  createWindow();

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        "Content-Security-Policy": ["script-src 'self'"]
      }
    });
  });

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
  const directory_content = await fs.promises.readdir(directory);
  const csv_file = directory_content.filter(file => file.endsWith("_st.csv"))![0];

  const worker = new Worker(`${__dirname}/workers/logparser.js`);
  const w = Comlink.wrap<LogParser>(NodeEndpoint(worker));
  await w.parse(path.join(directory, csv_file)).then(lines => {
    parseResult = lines;
    console.debug(`Supplied performance log contains ${parseResult.events.length} events.`);
  });

  directory_content
    .filter(file => file.endsWith(".png"))
    .map(image_name => {
      const imagew = new Worker(`${__dirname}/workers/image.js`);
      const loader = Comlink.wrap<ImageLoader>(NodeEndpoint(imagew));
      const full_path = path.join(directory, image_name);
      const key = parseInt(path.parse(image_name).name);
      loader.load(full_path).then(val => {
        image_cache.set(key, val);
      });
    });
}

function getGlobalData(): GlobalResult {
  return parseResult.global_log;
}

async function getSsim(event: IpcMainInvokeEvent, firstFrame: number, secondFrame: number): Promise<number> {
  const imagew = new Worker(`${__dirname}/workers/image.js`);
  const loader = Comlink.wrap<ImageLoader>(NodeEndpoint(imagew));
  return loader.ssim(image_cache.get(firstFrame)!.path, image_cache.get(secondFrame)!.path);
}

async function loadFrame(event: IpcMainInvokeEvent, frame: number) {
  const graph_definition = await openGraph(frame);
}

async function openGraph(frame: number): Promise<string> {
  const image = image_cache.get(frame);
  const f = await fs.promises.readFile(image!.path);
  const meta = png.decode(f);
  return meta.compressedText!["MegaMol project"];
}
