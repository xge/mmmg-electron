import * as png from "@vivaxy/png";
import ImageResizeLinear from "image-resize-linear";
import * as fs from "node:fs";
import workerpool from "workerpool";
const ImageMSSSIM = require("image-ms-ssim");

import type {Image} from "~shared/types";

export type ImageLoader = {
  load(fullPath: string): Promise<Image>;
  ssim(first: Image, second: Image): Promise<number>;
};

export async function load(fullPath: string): Promise<Image> {
  const buffer = await fs.promises.readFile(fullPath);
  const data = png.decode(buffer);
  const graph_definition = data.compressedText!["MegaMol project"];
  const frame = parseInt(data.text!["Frame ID"]);
  return {
    graph_definition: graph_definition,
    path: fullPath,
    b64: `data:image/png;base64,${buffer.toString("base64")}`,
    frame: frame
  };
}

export async function ssim(first_i: Image, second_i: Image): Promise<number> {
  const first_f = await fs.promises.readFile(first_i.path);
  const first = png.decode(first_f);
  const IIMAGE_1 = {
    data: first.data,
    width: first.width,
    height: first.height,
    channels: 4
  };
  const first_r = {
    data: [],
    width: 640,
    height: 360,
    channels: 4
  };
  ImageResizeLinear.linear(IIMAGE_1, first_r);

  const second_f = await fs.promises.readFile(second_i.path);
  const second = png.decode(second_f);
  const IIMAGE_2 = {
    data: second.data,
    width: second.width,
    height: second.height,
    channels: 4
  };
  const second_r = {
    data: [],
    width: 640,
    height: 360,
    channels: 4
  };
  ImageResizeLinear.linear(IIMAGE_2, second_r);

  const difference = ImageMSSSIM.compare(first_r, second_r);
  return difference.msssim as number;
}

const api: ImageLoader = {
  load: load,
  ssim: ssim
};

workerpool.worker(api);
