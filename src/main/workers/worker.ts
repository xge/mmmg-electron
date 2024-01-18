import workerpool from "workerpool";
import {load, ssim} from "./image";
import {parse} from "./logparser";

const api = {
  load: load,
  ssim: ssim,
  parse: parse
};

workerpool.worker(api);
