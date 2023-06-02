import type {GlobalResult, GraphDiff, History, ModuleGraph} from "~shared/types";
/**
 * Should match main/preload.ts for typescript support in renderer
 */
export default interface ElectronApi {
  openDataDir: () => Promise<string>;
  saveFile: (filename: string) => Promise<any>;
  checkDir: (path: string) => Promise<any>;
  loadData: (directory: string) => Promise<void>;
  getGlobalData: () => Promise<GlobalResult>;
  getSsim: (first: number, second: number) => Promise<number>;
  loadFrameData: (frame: number) => Promise<ModuleGraph>;
  getImg: (frame: number) => Promise<string>;
  getHistory: (parent: string, frame: number) => Promise<History>;
  getDiff: (first: number, second: number) => Promise<GraphDiff>;
}

declare global {
  interface Window {
    electron: ElectronApi;
  }
}
