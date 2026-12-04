import assert from "node:assert/strict";
import { test } from "node:test";
import { prepareSupportImage } from "./prepareSupportImage.ts";

const png = new File([Uint8Array.of(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)], "clipboard", { type: "" });
const heic = new File([Uint8Array.of(0, 0, 0, 12), "ftypheic"], "photo.heic");
const maxBytes = 1_048_576;

test("compresses and cleans up support images using browser primitives", async (t) => {
  const encodes = [];
  const fills = [];
  const requestedTypes = [];
  const revoked = [];
  let canDecode = true;
  let encodeSize = () => maxBytes;

  const context = {
    fillRect(...rect) { fills.push([this.fillStyle, ...rect]); },
    drawImage() {},
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext() { return context; },
    toBlob(resolve, type, quality) {
      encodes.push([this.width, this.height, type, quality]);
      resolve(new Blob([new Uint8Array(encodeSize(this.width, quality))], { type }));
    },
  };
  globalThis.document = { createElement: () => canvas };
  globalThis.Image = class {
    naturalWidth = 2400;
    naturalHeight = 1200;

    async decode() {
      if (!canDecode) throw new Error("Decoder unavailable");
    }
  };
  t.after(() => {
    delete globalThis.document;
    delete globalThis.Image;
  });
  t.mock.method(URL, "createObjectURL", (blob) => {
    requestedTypes.push(blob.type);
    return "blob:mock-image";
  });
  t.mock.method(URL, "revokeObjectURL", (url) => revoked.push(url));

  encodeSize = (width, quality) => quality > 0.75 ? maxBytes + 1 : maxBytes;
  const compressed = await prepareSupportImage(png);
  assert.equal(compressed.blob.type, "image/jpeg");
  assert.equal(compressed.blob.size, maxBytes);
  assert.equal(Buffer.from(compressed.data, "base64").length, maxBytes);
  assert.match(compressed.data, /^[A-Za-z0-9+/]+={0,2}$/);
  assert.deepEqual(encodes, [[1600, 800, "image/jpeg", 0.86], [1600, 800, "image/jpeg", 0.75]]);
  assert.deepEqual(fills, [["#fff", 0, 0, 1600, 800]]);
  assert.deepEqual([canvas.width, canvas.height], [0, 0]);

  encodeSize = (width) => width > 1200 ? maxBytes + 1 : 8;
  assert.equal((await prepareSupportImage(heic)).blob.size, 8);
  assert.deepEqual(encodes[encodes.length - 1], [1200, 600, "image/jpeg", 0.86]);
  assert.deepEqual(requestedTypes, ["image/png", "image/heic"]);

  encodeSize = () => maxBytes + 1;
  await assert.rejects(prepareSupportImage(png), { code: "imageProcessingError" });
  canDecode = false;
  await assert.rejects(prepareSupportImage(heic), { code: "imageUnsupported" });
  assert.equal(revoked.length, 4);

  await assert.rejects(prepareSupportImage(new File(["<svg/>"], "fake.png")), { code: "imageUnsupported" });
  await assert.rejects(prepareSupportImage(new File([new Uint8Array(10 * maxBytes + 1)], "large.png")), { code: "imageTooLarge" });
  assert.equal(requestedTypes.length, 4);
});
