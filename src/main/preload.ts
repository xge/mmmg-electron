import {contextBridge, ipcRenderer} from "electron";

contextBridge.exposeInMainWorld("electron", {
  openDataDir: () => ipcRenderer.invoke("dialog:openDirectory"),
  saveFile: (filename: string) => ipcRenderer.invoke("dialog:saveFile", filename),
  checkDir: (path: string) => ipcRenderer.invoke("checkDataDir", path),
  loadData: (directory: string) => ipcRenderer.invoke("loadData", directory)
});
