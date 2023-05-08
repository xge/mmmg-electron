import {contextBridge, ipcRenderer} from "electron";

contextBridge.exposeInMainWorld("electron", {
  openDataDir: () => ipcRenderer.invoke("dialog:openDirectory"),
  checkDir: (path: string) => ipcRenderer.invoke("checkDataDir", path),
  openDialog: (method: string, config: {}) => ipcRenderer.invoke("dialog", method, config),
  openGraph: (image: string) => ipcRenderer.invoke("openGraph", image),
  openImage: () => ipcRenderer.invoke("openImage"),
  openLog: () => ipcRenderer.invoke("openLog"),
  ssim: (first: string, second: string) => ipcRenderer.invoke("ssim", first, second)
});
