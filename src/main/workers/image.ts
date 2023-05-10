import * as png from "@vivaxy/png";
import {COLOR_TYPES_TO_CHANNEL_PER_PIXEL} from "@vivaxy/png/lib/helpers/color-types";
import * as fs from "node:fs";
import workerpool from "workerpool";
const ImageMSSSIM = require("image-ms-ssim");

import type {ImageB64} from "~shared/types";

export interface ImageLoader {
  load(fullPath: string): Promise<ImageB64>;
  ssim(firstFullPath: string, secondFullPath: string): Promise<number>;
}

async function load(fullPath: string): Promise<ImageB64> {
  console.time(fullPath);
  const buffer = await fs.promises.readFile(fullPath);
  console.timeEnd(fullPath);
  return {
    path: fullPath,
    b64: buffer.toString("base64")
  };
}

export async function ssim(firstFullPath: string, secondFullPath: string): Promise<number> {
  console.time(`ssim-${firstFullPath}x${secondFullPath}`);
  const IMAGE_1 = await fs.promises.readFile(firstFullPath);
  const IMAGE_2 = await fs.promises.readFile(secondFullPath);
  const IMAGE_1_META = png.decode(IMAGE_1);
  const IIMAGE_1 = {
    data: IMAGE_1_META.data,
    width: IMAGE_1_META.width,
    height: IMAGE_1_META.height,
    channels: COLOR_TYPES_TO_CHANNEL_PER_PIXEL[IMAGE_1_META.colorType]
  };

  const IMAGE_2_META = png.decode(IMAGE_2);
  const IIMAGE_2 = {
    data: IMAGE_2_META.data,
    width: IMAGE_2_META.width,
    height: IMAGE_2_META.height,
    channels: COLOR_TYPES_TO_CHANNEL_PER_PIXEL[IMAGE_2_META.colorType]
  };

  const difference = ImageMSSSIM.compare(IIMAGE_1, IIMAGE_2);
  console.timeEnd(`ssim-${firstFullPath}x${secondFullPath}`);
  return difference.msssim as number;
}

const api: ImageLoader = {
  load: load,
  ssim: ssim
};

workerpool.worker(api);
