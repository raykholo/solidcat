# The program in two halves

SolidCat's program is 231 MB unpacked, and a first visit had to wait for all of it. `split.py` cuts the finished
program in two with Binaryen's `wasm-split`: the first half (6.8 MB over the line) has every function the start page
calls, and the second (43.7 MB) arrives while the page is already in use.

- **What goes into the first half** comes from a recording: `record.mjs` opens a copy of exactly this build that notes its
  calls, as 21 visitors (small and large windows, eight languages, phones, tablets, Chrome, Firefox, and Safari's
  engine, with WebGPU, without it, from a link, and with storage refused, as in Safari's private windows). It fits no other build, so every build is recorded anew.
- **Somebody who has been here before** waits for both halves, because the app opens with their designs.
- **Clicks and keys** made before the second half is here wait for it, with a note of how much is still to come. When it
  can't be had, the note says so. It then offers "Try again".
- **When the start page itself calls a missing function**, it starts anew with both halves. That shouldn't happen: such
  a visitor belongs in `record.mjs`.
- **Firefox gets the program whole** (`WHOLE` in `split.py`): it compiles the program anew on every visit, and two parts
  take it 0.5 to 1 s longer than one. When the whole file can't be had, it takes the halves too.
- **Helper files** (`unpack.js`, `halves.js`, `compute-worker.js`, `programs-ahead.js`, and `pipelines-ahead.js`) are asked for with a stamp of
  their contents (`shell.py`). Without it, a browser that still held the last version's files never got past the loading screen.

Before every release, run `tests/update.mjs` with the live site and the new one, in Chrome, Firefox, and WebKit, and
`tests/refused.mjs` with the new one: visits whose browser refuses file storage.

To go back to one file, start the workflow without `halves`; pages and kept files of either kind update to the other.
