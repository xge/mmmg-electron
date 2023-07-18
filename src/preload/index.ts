import {electronAPI} from "@electron-toolkit/preload";
import {contextBridge, ipcRenderer} from "electron";
import type {GlobalResult, GraphDiff, History, Metric, ModuleGraph, CheckResult} from "@types";

export interface API {
  openDataDir: () => Promise<string>;
  checkDir: (path: string) => Promise<CheckResult>;
  loadData: (directory: string) => Promise<void>;
  getGlobalData: () => Promise<GlobalResult>;
  getSsim: (first: number, second: number) => Promise<number>;
  loadFrameData: (frame: number, metric: Metric) => Promise<ModuleGraph>;
  getImg: (frame: number, fullscreen?: boolean) => Promise<string>;
  getHistory: (parent: string, frame: number) => Promise<History>;
  getDiff: (first: number, second: number, metric: Metric) => Promise<GraphDiff>;
  saveFile: (filename: string) => Promise<void>;
}

const api: API = {
  openDataDir: () => ipcRenderer.invoke("dialog:openDirectory"),
  checkDir: path => ipcRenderer.invoke("checkDataDir", path),
  loadData: directory => ipcRenderer.invoke("loadData", directory),
  getGlobalData: () => ipcRenderer.invoke("getGlobalData"),
  getSsim: (first, second) => ipcRenderer.invoke("getSsim", first, second),
  loadFrameData: (frame, metric) => ipcRenderer.invoke("loadFrameData", frame, metric),
  getImg: (frame, fullscreen) => ipcRenderer.invoke("getImg", frame, fullscreen),
  getHistory: (parent, frame) => ipcRenderer.invoke("getHistory", parent, frame),
  getDiff: (first, second, metric) => ipcRenderer.invoke("getDiff", first, second, metric),
  saveFile: filename => ipcRenderer.invoke("dialog:saveFile", filename)
};

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld("electron", electronAPI);
    contextBridge.exposeInMainWorld("api", api);
  } catch (error) {
    console.error(error);
  }
} else {
  // @ts-ignore (define in dts)
  window.electron = electronAPI;
  // @ts-ignore (define in dts)
  window.api = api;
}
