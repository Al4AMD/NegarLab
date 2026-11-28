import { dct8, idct8 } from "./dct";
import type { RgbaImage } from "./types";

const HEADER_BITS = 32;
const REPETITIONS = 3;
const COEFFICIENT = 26;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function bitsOf(bytes: Uint8Array): number[] {
  const bits: number[] = [];
  const push = (value: number): void => {
    for (let bit = 31; bit >= 0; bit -= 1) bits.push((value >>> bit) & 1);
  };
  push(bytes.length);
  for (const byte of bytes) {
    for (let bit = 7; bit >= 0; bit -= 1) bits.push((byte >> bit) & 1);
  }
  return bits;
}

function bytesFromBits(bits: readonly number[]): Uint8Array {
  const out = new Uint8Array(Math.floor(bits.length / 8));
  for (let index = 0; index < out.length; index += 1) {
    let byte = 0;
    for (let bit = 0; bit < 8; bit += 1) {
      byte = (byte << 1) | (bits[index * 8 + bit] ?? 0);
    }
    out[index] = byte;
  }
  return out;
}

export function lsbCapacity(image: RgbaImage): number {
  return Math.max(0, Math.floor((image.width * image.height * 3) / 8) - 4);
}

export function lsbEmbed(image: RgbaImage, text: string): RgbaImage {
  const bytes = new TextEncoder().encode(text);
  const total = image.width * image.height * 3;
  if (bytes.length > lsbCapacity(image) || total < HEADER_BITS + bytes.length * 8) {
    throw new RangeError("payload_too_large");
  }
  const bits = bitsOf(bytes);
  const data = new Uint8ClampedArray(image.data);
  let cursor = 0;
  for (let index = 0; index < image.width * image.height; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      if (cursor >= bits.length) break;
      const offset = index * 4 + channel;
      data[offset] = ((data[offset] ?? 0) & 0xfe) | (bits[cursor] ?? 0);
      cursor += 1;
    }
    if (cursor >= bits.length) break;
  }
  return { width: image.width, height: image.height, data };
}

export function lsbExtract(image: RgbaImage): string {
  const total = image.width * image.height * 3;
  if (total < HEADER_BITS) throw new Error("no_payload");
  let cursor = 0;
  const nextBit = (): number => {
    const index = Math.floor(cursor / 3);
    const channel = cursor % 3;
    cursor += 1;
    return (image.data[index * 4 + channel] ?? 0) & 1;
  };
  let length = 0;
  for (let bit = 0; bit < HEADER_BITS; bit += 1) length = (length << 1) | nextBit();
  if (length > lsbCapacity(image) || HEADER_BITS + length * 8 > total) {
    throw new Error("no_payload");
  }
  const bits: number[] = [];
  for (let bit = 0; bit < length * 8; bit += 1) bits.push(nextBit());
  return new TextDecoder().decode(bytesFromBits(bits));
}

export function lsbDifference(original: RgbaImage, embedded: RgbaImage): RgbaImage {
  const width = original.width;
  const height = original.height;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      const offset = index * 4 + channel;
      const changed = ((original.data[offset] ?? 0) & 1) !== ((embedded.data[offset] ?? 0) & 1);
      data[offset] = changed ? 255 : 0;
    }
    data[index * 4 + 3] = 255;
  }
  return { width, height, data };
}

function blockCount(image: RgbaImage): number {
  return Math.floor(image.width / 8) * Math.floor(image.height / 8);
}

export function dctWatermarkCapacity(image: RgbaImage): number {
  return Math.max(
    0,
    Math.floor((blockCount(image) - HEADER_BITS * REPETITIONS) / (REPETITIONS * 8)),
  );
}

function blockAt(image: RgbaImage, block: number): { x: number; y: number } {
  const blocksX = Math.floor(image.width / 8);
  return { x: (block % blocksX) * 8, y: Math.floor(block / blocksX) * 8 };
}

function readBlock(image: RgbaImage, block: number, channel: number): Float64Array {
  const { x, y } = blockAt(image, block);
  const values = new Float64Array(64);
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      values[row * 8 + column] =
        image.data[((y + row) * image.width + x + column) * 4 + channel] ?? 0;
    }
  }
  return values;
}

function writeBlock(
  data: Uint8ClampedArray,
  width: number,
  block: number,
  blocksX: number,
  channel: number,
  values: Float64Array,
): void {
  const x = (block % blocksX) * 8;
  const y = Math.floor(block / blocksX) * 8;
  for (let row = 0; row < 8; row += 1) {
    for (let column = 0; column < 8; column += 1) {
      const value = clamp(values[row * 8 + column] ?? 0, 0, 255);
      data[((y + row) * width + x + column) * 4 + channel] = Math.round(value);
    }
  }
}

function coefficient(image: RgbaImage, block: number, channel: number): number {
  return dct8(readBlock(image, block, channel))[COEFFICIENT] ?? 0;
}

export function dctWatermarkEmbed(image: RgbaImage, text: string, strength: number): RgbaImage {
  const bytes = new TextEncoder().encode(text);
  const blocks = blockCount(image);
  const bits = bitsOf(bytes);
  const needed = bits.length * REPETITIONS;
  if (bytes.length > dctWatermarkCapacity(image) || needed > blocks) {
    throw new RangeError("payload_too_large");
  }
  const step = clamp(strength, 5, 50);
  const data = new Uint8ClampedArray(image.data);
  const blocksX = Math.floor(image.width / 8);
  let block = 0;
  for (const bit of bits) {
    for (let repetition = 0; repetition < REPETITIONS; repetition += 1) {
      for (let channel = 0; channel < 3; channel += 1) {
        const values = readBlock(image, block, channel);
        const coeffs = dct8(values);
        const current = coeffs[COEFFICIENT] ?? 0;
        let quantized = Math.round(current / step);
        if ((quantized & 1) !== bit) {
          quantized += quantized >= 0 ? 1 : -1;
        }
        coeffs[COEFFICIENT] = quantized * step;
        writeBlock(data, image.width, block, blocksX, channel, idct8(coeffs));
      }
      block += 1;
    }
  }
  return { width: image.width, height: image.height, data };
}

function readBit(image: RgbaImage, block: number, step: number): number {
  let ones = 0;
  let total = 0;
  for (let repetition = 0; repetition < REPETITIONS; repetition += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      const quantized = Math.round(coefficient(image, block + repetition, channel) / step);
      if (quantized & 1) ones += 1;
      total += 1;
    }
  }
  return ones * 2 > total ? 1 : 0;
}

export function dctWatermarkDetect(image: RgbaImage, strength: number): string {
  const blocks = blockCount(image);
  if (blocks < HEADER_BITS * REPETITIONS) throw new Error("no_payload");
  const step = clamp(strength, 5, 50);
  const header: number[] = [];
  for (let bit = 0; bit < HEADER_BITS; bit += 1) {
    header.push(readBit(image, bit * REPETITIONS, step));
  }
  let length = 0;
  for (const bit of header) length = (length << 1) | bit;
  const needed = (HEADER_BITS + length * 8) * REPETITIONS;
  if (length > dctWatermarkCapacity(image) || needed > blocks) {
    throw new Error("no_payload");
  }
  const bits: number[] = [];
  for (let bit = 0; bit < length * 8; bit += 1) {
    bits.push(readBit(image, (HEADER_BITS + bit) * REPETITIONS, step));
  }
  return new TextDecoder().decode(bytesFromBits(bits));
}

export function elaDifference(
  original: RgbaImage,
  recompressed: RgbaImage,
  scale: number,
): RgbaImage {
  const width = original.width;
  const height = original.height;
  const factor = clamp(scale, 1, 50);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    for (let channel = 0; channel < 3; channel += 1) {
      const offset = index * 4 + channel;
      const difference = Math.abs((original.data[offset] ?? 0) - (recompressed.data[offset] ?? 0));
      data[offset] = Math.min(255, difference * factor);
    }
    data[index * 4 + 3] = 255;
  }
  return { width, height, data };
}
