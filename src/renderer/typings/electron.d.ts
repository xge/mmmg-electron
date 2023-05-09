import type {GlobalResult, ModuleGraph} from "~shared/types";
/**
 * Should match main/preload.ts for typescript support in renderer
 */
export default interface ElectronApi {
  openDataDir: () => Promise<string>;
  saveFile: (filename: string) => Promise<any>;
  checkDir: (path: string) => Promise<any>;
  loadData: (directory: string) => Promise<any>;
  getGlobalData: () => Promise<GlobalResult>;
  getSsim: (firstFrame: number, secondFrame: number) => Promise<number>;
  loadFrame: (frame: number) => Promise<ModuleGraph>;
}

declare global {
  interface Window {
    electron: ElectronApi;
  }
}
