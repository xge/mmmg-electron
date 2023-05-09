import {contextBridge, ipcRenderer} from "electron";
import type {GlobalResult, ModuleGraph} from "~shared/types";

contextBridge.exposeInMainWorld("electron", {
  openDataDir: () => ipcRenderer.invoke("dialog:openDirectory"),
  saveFile: (filename: string) => ipcRenderer.invoke("dialog:saveFile", filename),
  checkDir: (path: string) => ipcRenderer.invoke("checkDataDir", path),
  loadData: (directory: string) => ipcRenderer.invoke("loadData", directory),
  getGlobalData: () => ipcRenderer.invoke("getGlobalData") as Promise<GlobalResult>,
  getSsim: (firstFrame: number, secondFrame: number) =>
    ipcRenderer.invoke("getSsim", firstFrame, secondFrame) as Promise<number>,
  loadFrame: (frame: number) => ipcRenderer.invoke("loadFrame", frame) as Promise<ModuleGraph>
});
