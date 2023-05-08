import {app, BrowserWindow, ipcMain, session, dialog, IpcMainInvokeEvent} from "electron";
import {join} from "path";
import * as fs from "node:fs";
import * as path from "node:path";
import * as readline from "node:readline/promises";
import * as workerpool from "workerpool";
import * as png from "@vivaxy/png";

function createWindow() {
  const mainWindow = new BrowserWindow({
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
  ipcMain.handle("checkDataDir", checkDataDir);

  ipcMain.handle("openGraph", openGraph);
  ipcMain.handle("openImage", openImage);
  ipcMain.handle("openLog", openLog);
  ipcMain.handle("ssim", ssim);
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
    console.log(headers);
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

async function openImage() {
  const {canceled, filePaths} = await dialog.showOpenDialog({
    filters: [{name: "png", extensions: ["png"]}],
    properties: ["openFile"]
  });
  if (!canceled) {
    const p = filePaths[0];
    const buffer = await fs.promises.readFile(p);
    const b64 = buffer.toString("base64");
    return {path: p, b64: b64};
  }
}

async function openLog() {
  const {canceled, filePaths} = await dialog.showOpenDialog({
    filters: [{name: "csv", extensions: ["csv"]}],
    properties: ["openFile"]
  });
  if (!canceled) {
    const p = filePaths[0];
    console.log(p);
    const pool = workerpool.pool(__dirname + "/workers/logparser.js");
    const worker = await pool.proxy();
    const result = await worker.parse(p);
    console.log(result);
    return result;
  }
}

async function openGraph(event: IpcMainInvokeEvent, image: string) {
  const f = await fs.promises.readFile(image);
  const meta = png.decode(f);
  return meta.compressedText!["MegaMol project"];
}

async function ssim(event: IpcMainInvokeEvent, first: string, second: string) {
  const pool = workerpool.pool(__dirname + "/workers/ssim.js");
  return pool.proxy().then(function (worker) {
    return worker.ssim(first, second);
  });
}

ipcMain.on("image", (event, slot: "first" | "second") => {
  dialog.showOpenDialog({filters: [{name: "png", extensions: ["png"]}], properties: ["openFile"]}).then(value => {
    const p = value.filePaths[0];
    fs.readFile(p, (err, buffer) => {
      const b64 = buffer.toString("base64");
      event.reply("image", slot, p, b64);
    });
  });
});
