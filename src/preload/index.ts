import {electronAPI} from "@electron-toolkit/preload";
import {contextBridge, ipcRenderer} from "electron";
import type {GlobalResult, GraphDiff, History, ModuleGraph, CheckResult} from "../types";

export interface API {
  openDataDir: () => Promise<string>;
  saveFile: (filename: string) => Promise<void>;
  checkDir: (path: string) => Promise<CheckResult>;
  loadData: (directory: string) => Promise<void>;
  getGlobalData: () => Promise<GlobalResult>;
  getSsim: (first: number, second: number) => Promise<number>;
  loadFrameData: (frame: number) => Promise<ModuleGraph>;
  getImg: (frame: number) => Promise<string>;
  getHistory: (parent: string, frame: number) => Promise<History>;
  getDiff: (first: number, second: number) => Promise<GraphDiff>;
}

const api: API = {
  openDataDir: () => ipcRenderer.invoke("dialog:openDirectory"),
  saveFile: filename => ipcRenderer.invoke("dialog:saveFile", filename),
  checkDir: path => ipcRenderer.invoke("checkDataDir", path),
  loadData: directory => ipcRenderer.invoke("loadData", directory),
  getGlobalData: () => ipcRenderer.invoke("getGlobalData"),
  getSsim: (first, second) => ipcRenderer.invoke("getSsim", first, second),
  loadFrameData: frame => ipcRenderer.invoke("loadFrameData", frame),
  getImg: frame => ipcRenderer.invoke("getImg", frame),
  getHistory: (parent, frame) => ipcRenderer.invoke("getHistory", parent, frame),
  getDiff: (first, second) => ipcRenderer.invoke("getDiff", first, second)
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
