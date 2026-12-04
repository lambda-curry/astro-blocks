const maxSide = 8000;
const maxJpegPadding = 64 * 1024;
const pngSignature = Buffer.from("89504e470d0a1a0a", "hex");

function pngDimensions(bytes) {
  if (bytes.length < 33 || !bytes.subarray(0, 8).equals(pngSignature) ||
      bytes.readUInt32BE(8) !== 13 || bytes.toString("latin1", 12, 16) !== "IHDR") return;
  let hasData = false;
  for (let offset = 8; offset + 12 <= bytes.length;) {
    const length = bytes.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) return;
    const tag = bytes.toString("latin1", offset + 4, offset + 8);
    if (tag === "IDAT" && length) hasData = true;
    if (tag === "IEND") {
      if (hasData && length === 0 && end === bytes.length) return [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];
      return;
    }
    offset = end;
  }
}

function jpegDimensions(bytes) {
  if (bytes.length < 4 || bytes.readUInt16BE(0) !== 0xffd8) return;
  let dimensions;
  let scanning = false;
  let hasScan = false;
  for (let offset = 2; offset < bytes.length;) {
    if (scanning) {
      offset = bytes.indexOf(0xff, offset);
      if (offset < 0) return;
    }
    if (bytes[offset++] !== 0xff) return;
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset++];
    if (scanning && (marker === 0 || (marker >= 0xd0 && marker <= 0xd7))) continue;
    if (marker === 0xd9) return hasScan && bytes.length - offset <= maxJpegPadding ? dimensions : undefined;
    if (!marker || marker === 0xd8 || offset + 2 > bytes.length) return;
    const length = bytes.readUInt16BE(offset);
    const end = offset + length;
    if (length < 2 || end > bytes.length) return;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 8 || bytes[offset + 7] === 0 || length !== 8 + 3 * bytes[offset + 7]) return;
      dimensions = [bytes.readUInt16BE(offset + 5), bytes.readUInt16BE(offset + 3)];
    }
    if (marker === 0xda) {
      const components = bytes[offset + 2];
      if (!dimensions || !components || length !== 6 + 2 * components || end >= bytes.length - 2) return;
      hasScan = scanning = true;
    } else {
      scanning = scanning && marker === 0xdc;
    }
    offset = end;
  }
}

function webpImageSize(tag, block) {
  if (tag === "VP8 " && block.length > 10 && !(block[0] & 1) &&
      block.subarray(3, 6).equals(Buffer.from([0x9d, 0x01, 0x2a]))) {
    const firstPartitionLength = block.readUIntLE(0, 3) >>> 5;
    if (firstPartitionLength && 10 + firstPartitionLength <= block.length) {
      return [block.readUInt16LE(6) & 0x3fff, block.readUInt16LE(8) & 0x3fff];
    }
  }
  if (tag === "VP8L" && block.length > 5 && block[0] === 0x2f) {
    const bits = block.readUInt32LE(1);
    if ((bits >>> 29) === 0) return [(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1];
  }
}

function webpChunks(bytes, start, visit) {
  let offset = start;
  while (offset + 8 <= bytes.length) {
    const tag = bytes.toString("latin1", offset, offset + 4);
    const length = bytes.readUInt32LE(offset + 4);
    const end = offset + 8 + length;
    const next = end + (length & 1);
    if (next > bytes.length || (next > end && bytes[end] !== 0)) return false;
    visit(tag, bytes.subarray(offset + 8, end), offset);
    offset = next;
  }
  return offset === bytes.length;
}

function webpDimensions(bytes) {
  if (bytes.length < 12 || bytes.toString("latin1", 0, 4) !== "RIFF" ||
      bytes.toString("latin1", 8, 12) !== "WEBP" || bytes.readUInt32LE(4) + 8 !== bytes.length) return;
  let image;
  let canvas;
  let animated = false;
  let valid = true;
  if (!webpChunks(bytes, 12, (tag, block, offset) => {
    if (tag === "VP8X") {
      if (offset !== 12 || block.length !== 10) { valid = false; return; }
      canvas = [block.readUIntLE(4, 3) + 1, block.readUIntLE(7, 3) + 1];
    } else if (tag === "VP8 " || tag === "VP8L") {
      image = webpImageSize(tag, block);
      if (!image) valid = false;
    } else if (tag === "ANMF") {
      if (block.length < 16 || !canvas) { valid = false; return; }
      const frame = [block.readUIntLE(6, 3) + 1, block.readUIntLE(9, 3) + 1];
      let size;
      if (!webpChunks(block, 16, (child, payload) => { size ??= webpImageSize(child, payload); }) ||
          !size || size[0] !== frame[0] || size[1] !== frame[1] ||
          block.readUIntLE(0, 3) * 2 + frame[0] > canvas[0] || block.readUIntLE(3, 3) * 2 + frame[1] > canvas[1]) {
        valid = false;
      }
      animated = true;
    }
  }) || !valid) return;
  if (animated) return canvas;
  if (image && (!canvas || (canvas[0] === image[0] && canvas[1] === image[1]))) return image;
}

export function validRaster(bytes, contentType) {
  const parse = { "image/jpeg": jpegDimensions, "image/png": pngDimensions, "image/webp": webpDimensions }[contentType];
  return parse?.(bytes)?.every((side) => side >= 1 && side <= maxSide) === true;
}
