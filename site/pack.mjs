// Pack a built site's app for the line: <name>_bg.wasm.br next to <name>_bg.wasm (unpack/unpack.js reads it).
//   node pack.mjs <site's folder> [folder that keeps packed files]
// About 10 minutes for 277 MB. A packed file that is there already, or kept from an earlier run, is used when it
// unpacks to the same bytes. The folder keeps the eight newest.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import zlib from "node:zlib";

const [site, keep] = process.argv.slice(2);
const digest = async (...streams) => {
  const hash = createHash("sha256");
  await pipeline(...streams, async (source) => { for await (const part of source) hash.update(part); });
  return hash.digest("hex");
};
// Cut in two (split.py), the app has a second file, <name>_rest.wasm, and <name>_whole.wasm for browsers that get it whole.
const names = fs.readdirSync(site).filter((name) => /_(bg|rest|whole)\.wasm$/.test(name)).sort();
if (names.filter((name) => name.endsWith("_bg.wasm")).length !== 1 || names.length > 3) throw new Error(`${site}: expected one app, found ${names.join(", ") || "none"}`);
for (const name of names) await pack(name);

async function pack(name) {
  const plain = path.join(site, name), packed = plain + ".br", size = fs.statSync(plain).size;
  const sum = await digest(fs.createReadStream(plain)), kept = keep && path.join(keep, `${sum.slice(0, 32)}.br`);
  const same = async () => (await digest(fs.createReadStream(packed), zlib.createBrotliDecompress())) === sum;
  if (kept && !fs.existsSync(packed) && fs.existsSync(kept)) fs.copyFileSync(kept, packed);
  if (fs.existsSync(packed) && (await same().catch(() => false))) {
    console.log(`${packed}: packed already`);
  } else {
    const { BROTLI_PARAM_QUALITY, BROTLI_PARAM_LGWIN, BROTLI_PARAM_SIZE_HINT } = zlib.constants;
    const params = { [BROTLI_PARAM_QUALITY]: 11, [BROTLI_PARAM_LGWIN]: 24, [BROTLI_PARAM_SIZE_HINT]: size };
    await pipeline(fs.createReadStream(plain, { highWaterMark: 1 << 22 }), zlib.createBrotliCompress({ params, chunkSize: 1 << 20 }), fs.createWriteStream(packed));
    if (!(await same())) throw new Error(`${packed} doesn't unpack to the app`);
  }
  console.log(`${name}: ${(size / 1e6).toFixed(1)} MB, packed ${(fs.statSync(packed).size / 1e6).toFixed(1)} MB`);
  if (kept) {
    fs.mkdirSync(keep, { recursive: true });
    if (!fs.existsSync(kept)) fs.copyFileSync(packed, kept);
    fs.utimesSync(kept, new Date(), new Date());
    const newest = fs.readdirSync(keep).map((name) => path.join(keep, name)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs);
    for (const old of newest.slice(8)) fs.rmSync(old);
  }
}
