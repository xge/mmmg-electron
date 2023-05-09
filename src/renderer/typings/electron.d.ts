/**
 * Should match main/preload.ts for typescript support in renderer
 */
export default interface ElectronApi {
  openDataDir: () => Promise<string>;
  saveFile: (filename: string) => Promise<any>;
  checkDir: (path: string) => Promise<any>;
  loadData: (directory: string) => Promise<any>;
}

declare global {
  interface Window {
    electron: ElectronApi;
  }
}
