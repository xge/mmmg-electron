import * as workerpool from "workerpool";
import * as fs from "node:fs";
import * as png from "@vivaxy/png";
const ImageMSSSIM = require("image-ms-ssim");
import {COLOR_TYPES_TO_CHANNEL_PER_PIXEL} from "@vivaxy/png/lib/helpers/color-types";

async function ssim(first: string, second: string) {
  const IMAGE_1 = await fs.promises.readFile(first);
  const IMAGE_2 = await fs.promises.readFile(second);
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
  return {first: first, second: second, result: difference.msssim as number};
}

workerpool.worker({
  ssim: ssim
});
