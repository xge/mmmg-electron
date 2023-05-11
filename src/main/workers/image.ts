import * as png from "@vivaxy/png";
import {COLOR_TYPES_TO_CHANNEL_PER_PIXEL} from "@vivaxy/png/lib/helpers/color-types";
import * as fs from "node:fs";
import workerpool from "workerpool";
import Graph from "../graph";
const ImageMSSSIM = require("image-ms-ssim");

import type {Image} from "~shared/types";

export type ImageLoader = {
  load(fullPath: string): Promise<Image>;
  ssim(first: Image, second: Image): Promise<number>;
};

async function load(fullPath: string): Promise<Image> {
  console.time(fullPath);
  const buffer = await fs.promises.readFile(fullPath);
  const data = png.decode(buffer);
  const graph_definition = data.compressedText!["MegaMol project"];
  const g = new Graph(graph_definition);
  console.timeEnd(fullPath);
  return {
    data: data,
    graph: g.serialize(),
    path: fullPath
  };
}

export async function ssim(first: Image, second: Image): Promise<number> {
  console.time(`ssim-${first.path}x${second.path}`);

  const IIMAGE_1 = {
    data: first.data.data,
    width: first.data.width,
    height: first.data.height,
    channels: COLOR_TYPES_TO_CHANNEL_PER_PIXEL[first.data.colorType]
  };

  const IIMAGE_2 = {
    data: second.data.data,
    width: second.data.width,
    height: second.data.height,
    channels: COLOR_TYPES_TO_CHANNEL_PER_PIXEL[second.data.colorType]
  };

  const difference = ImageMSSSIM.compare(IIMAGE_1, IIMAGE_2);
  console.timeEnd(`ssim-${first.path}x${second.path}`);
  return difference.msssim as number;
}

const api: ImageLoader = {
  load: load,
  ssim: ssim
};

workerpool.worker(api);
