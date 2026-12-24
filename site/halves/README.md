# The program in two halves

SolidCat's program is 231 MB unpacked, and a first visit had to wait for all of it. `split.py` cuts the finished
program in two with Binaryen's `wasm-split`: the first half (6.8 MB over the line) has every function the start page
calls, and the second (43.7 MB) arrives while the page is already in use.

- **What goes into the first half** comes from a recording: `record.mjs` opens a copy of exactly this build that notes its
  calls, as 17 visitors (small and large windows, eight languages, phones, tablets, Chrome, Firefox, and Safari's
  engine, some without WebGPU, and some from a link). It fits no other build, so every build is recorded anew.
- **Somebody who has been here before** waits for both halves, because the app opens with their designs.
- **Clicks and keys** made before the second half is here wait for it, with a note of how much is still to come. If it
  can't be had, the note says so, and it offers "Try again".
- **When the start page itself calls a missing function**, it starts anew with both halves. That shouldn't happen: such
  a visitor belongs in `record.mjs`.
- **Firefox gets the program whole** (`WHOLE` in `split.py`): it compiles the program anew on every visit, and two parts
  take it 0.5 to 1 s longer than one. When the whole file can't be had, it takes the halves too.
- **Helper files** (`unpack.js`, `halves.js`, `compute-worker.js`, and `programs-ahead.js`) are asked for with a stamp of
  their contents (`shell.py`). Without it, a browser that still held the last version's files never got past the loading screen.

The main site's workflow (`pages.yml`) runs `tests/update.mjs` in Chromium before each deploy: somebody has the live site,
and the new one goes up. For a cut site it also runs `tests/loading.mjs` in Firefox, which gets the program whole. Before the first deploy of either kind, run it in Chrome, Firefox, and WebKit too.

## Switching it on for the main site

It's off until somebody switches it on. The preview (`learn-preview.yml`) is cut unless its `halves` box is cleared.
With `from_run`, a preview that is cut already stays cut either way.

1. Try it without a deploy: start the workflow **Pages** with `halves` on, `force` on, and `deploy` off. Its artifact
   `web-dist` is the cut site. A run may take 355 minutes, and cutting and packing add to it; `quick` leaves out the unit tests.
2. Set the repo variable `SOLIDCAT_HALVES` to `true` (under Settings: Secrets and variables > Actions >
   Variables). From then on every build is cut, the daily one too.
3. Start **Pages** with `force` on. Without it, a site that has the newest release already isn't built again.

One run can differ from the variable: `halves` is `default` (as the variable says), `on`, or `off`.

## Going back to one file

1. Delete the variable `SOLIDCAT_HALVES`, or set it to `false`.
2. Start **Pages** with `force` on. It builds the app anew, so it takes hours; `quick` leaves out the unit tests.

Pages and kept files of either kind update to the other, so nobody has to clear anything. While the live site is still
cut, a failed update check stops the deploy, as it does on the way there.

## The scripts

- `tools.sh` fetches `wasm-bindgen`, `wasm-opt`, and `wasm-split` before the long compile. Their versions and checksums are in
  it. A release that asks for another `wasm-bindgen` stops the build in its first minutes, until both are updated there.
- `halves.sh` cuts a built site on GitHub's build machine. `pack.mjs` and `shell.py` finish it.
- `live-site.sh` fetches the main site that is live now, or the preview. It takes the newest one that was deployed, also when a
  check after the deploy failed. A build that was only looked at doesn't count.
- `tests/test-split.py`, `tests/test-keep.py`, `tests/test-live-site.py`, and `tests/test-halves.mjs` check these scripts with
  small stand-ins. They need no build and no browser.
- Running `pack.mjs` and `shell.py --keep` on a finished site changes nothing in it. `shell.py` alone changes nothing either,
  unless this folder has a newer loading screen or download script than the site; then the site gets those.
