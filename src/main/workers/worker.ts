import {parentPort} from "node:worker_threads";
import * as Comlink from "comlink";
import nodeEndpoint from "comlink/dist/umd/node-adapter";

export interface MathWorker {
  doMath: () => number;
}

const w: MathWorker = {
  doMath(): number {
    return 4;
  }
};
Comlink.expose(w, nodeEndpoint(parentPort!));
