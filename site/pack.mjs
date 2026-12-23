// Pack a built site's app for the line: <name>_bg.wasm.br next to <name>_bg.wasm (unpack/unpack.js reads it).
//   node pack.mjs <site's folder> [quality 0-11]
// About 10 minutes at quality 11 for 277 MB. A packed file that is there already and unpacks to the same bytes stays.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import zlib from "node:zlib";

const [site, quality = "11"] = process.argv.slice(2);
const digest = async (...streams) => {
  const hash = createHash("sha256");
  await pipeline(...streams, async (source) => { for await (const part of source) hash.update(part); });
  return hash.digest("hex");
};
const names = fs.readdirSync(site).filter((name) => /_bg\.wasm$/.test(name));
if (names.length !== 1) throw new Error(`${site}: expected one app wasm, found ${names.length}`);
const plain = path.join(site, names[0]), packed = plain + ".br", size = fs.statSync(plain).size;
const same = async () => (await digest(fs.createReadStream(packed), zlib.createBrotliDecompress())) === (await digest(fs.createReadStream(plain)));
if (fs.existsSync(packed) && (await same().catch(() => false))) {
  console.log(`${packed}: packed already`);
} else {
  const { BROTLI_PARAM_QUALITY, BROTLI_PARAM_LGWIN, BROTLI_PARAM_SIZE_HINT } = zlib.constants;
  const params = { [BROTLI_PARAM_QUALITY]: Number(quality), [BROTLI_PARAM_LGWIN]: 24, [BROTLI_PARAM_SIZE_HINT]: size };
  await pipeline(fs.createReadStream(plain, { highWaterMark: 1 << 22 }), zlib.createBrotliCompress({ params, chunkSize: 1 << 20 }), fs.createWriteStream(packed));
  if (!(await same())) throw new Error(`${packed} doesn't unpack to the app`);
}
console.log(`${names[0]}: ${(size / 1e6).toFixed(1)} MB, packed ${(fs.statSync(packed).size / 1e6).toFixed(1)} MB`);
