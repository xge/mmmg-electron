import * as png from "@vivaxy/png";
import Metadata from "@vivaxy/png/lib/helpers/metadata";
const ImageResizeLinear = require("image-resize-linear");
const ImageMSSSIM = require("image-ms-ssim");
import * as fs from "node:fs";
import workerpool from "workerpool";
import {Buffer} from "node:buffer";
import type {Image} from "@types";

type Data = number[];
interface IImage {
  data: Data;
  width: number;
  height: number;
  channels: number;
}

export type ImageLoader = {
  load(fullPath: string, fullscreen: boolean): Image;
  ssim(first: Image, second: Image): number;
};

function resize(original: Metadata, fullscreen: boolean): Uint8Array {
  const from = {
    data: original.data,
    width: original.width,
    height: original.height,
    channels: 4
  };

  const to = {
    data: [] as Data,
    width: fullscreen ? 1920 : 640,
    height: fullscreen ? 1080 : 360,
    channels: 4
  };

  ImageResizeLinear.linear(from, to);

  original.data = to.data;
  original.width = to.width;
  original.height = to.height;
  original.text = {};
  original.compressedText = {};

  return png.encode(original);
}

function b64toiimg(from: string): IImage {
  const prefix = "data:image/png;base64,";
  const b = Buffer.from(from.substring(prefix.length), "base64");
  const img = png.decode(b);
  const iimg = {
    data: img.data,
    width: img.width,
    height: img.height,
    channels: 4
  };
  return iimg;
}

export function load(fullPath: string, fullscreen = false): Image {
  const buffer = fs.readFileSync(fullPath);
  const data = png.decode(buffer);
  const graph_definition = data.compressedText!["MegaMol project"];
  const frame = parseInt(data.text!["Frame ID"]);

  const b = Buffer.from(resize(data, fullscreen));

  return {
    graph_definition: graph_definition,
    path: fullPath,
    b64: `data:image/png;base64,${b.toString("base64")}`,
    frame: frame
  };
}

export function ssim(first_i: Image, second_i: Image): number {
  const iimg1 = b64toiimg(first_i.b64);
  const iimg2 = b64toiimg(second_i.b64);
  const difference = ImageMSSSIM.compare(iimg1, iimg2);
  return difference.msssim as number;
}

const api: ImageLoader = {
  load: load,
  ssim: ssim
};

workerpool.worker(api);
