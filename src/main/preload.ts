import {contextBridge, ipcRenderer} from "electron";
import type {GlobalResult, GraphDiff, History, ModuleGraph} from "~shared/types";

contextBridge.exposeInMainWorld("electron", {
  openDataDir: () => ipcRenderer.invoke("dialog:openDirectory"),
  saveFile: (filename: string) => ipcRenderer.invoke("dialog:saveFile", filename),
  checkDir: (path: string) => ipcRenderer.invoke("checkDataDir", path),
  loadData: async (directory: string): Promise<void> => ipcRenderer.invoke("loadData", directory),
  getGlobalData: () => ipcRenderer.invoke("getGlobalData") as Promise<GlobalResult>,
  getSsim: (first: number, second: number) => ipcRenderer.invoke("getSsim", first, second) as Promise<number>,
  loadFrameData: (frame: number) => ipcRenderer.invoke("loadFrameData", frame) as Promise<ModuleGraph>,
  getImg: (frame: number) => ipcRenderer.invoke("getImg", frame) as Promise<string>,
  getHistory: (parent: string, frame: number) => ipcRenderer.invoke("getHistory", parent, frame) as Promise<History>,
  getDiff: (first: number, second: number) => ipcRenderer.invoke("getDiff", first, second) as Promise<GraphDiff>
});
