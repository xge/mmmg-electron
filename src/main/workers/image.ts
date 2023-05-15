import * as png from "@vivaxy/png";
import ImageResizeLinear from "image-resize-linear";
import * as fs from "node:fs";
import workerpool from "workerpool";
const ImageMSSSIM = require("image-ms-ssim");

import type {Image} from "~shared/types";

export type ImageLoader = {
  load(fullPath: string): Promise<Image>;
  ssim(first: string, second: string): Promise<number>;
};

export async function load(fullPath: string): Promise<Image> {
  const buffer = await fs.promises.readFile(fullPath);
  const data = png.decode(buffer);
  const graph_definition = data.compressedText!["MegaMol project"];
  return {
    data: data,
    graph_definition: graph_definition,
    path: fullPath,
    b64: `data:image/png;base64,${buffer.toString("base64")}`
  };
}

export async function ssim(firstFullPath: string, secondFullPath: string): Promise<number> {
  const first = await load(firstFullPath);
  const IIMAGE_1 = {
    data: first.data.data,
    width: first.data.width,
    height: first.data.height,
    channels: 4
  };
  const first_r = {
    data: [],
    width: 640,
    height: 360,
    channels: 4
  };
  ImageResizeLinear.linear(IIMAGE_1, first_r);

  const second = await load(secondFullPath);
  const IIMAGE_2 = {
    data: second.data.data,
    width: second.data.width,
    height: second.data.height,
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
