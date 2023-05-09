import {OpenDialogReturnValue} from "electron";
/**
 * Should match main/preload.ts for typescript support in renderer
 */
export default interface ElectronApi {
  openDataDir: () => Promise<string>;
  checkDir: (path: string) => Promise<any>;
  openFile: () => Promise<string>;
  openDialog: (method: string, config: {}) => Promise<OpenDialogReturnValue>;
  openGraph: (image: string) => Promise<string>;
  openImage: () => Promise<{path: string; b64: string}>;
}

declare global {
  interface Window {
    electron: ElectronApi;
  }
}
