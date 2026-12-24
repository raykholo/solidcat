#!/usr/bin/env bash
# The tools that make the app's program: wasm-bindgen, wasm-opt, and wasm-split (the last two are Binaryen's). Each has its
# version and checksum here. Run it before the long compile, so a missing tool stops the build in its first
# minutes. Trunk finds them on the PATH and fetches nothing itself.
#   tools.sh <folder>             all of them; run it in the app's source, whose Cargo.lock names wasm-bindgen's version
#   tools.sh <folder> binaryen    only Binaryen, to cut a site that is built already
# Binaryen's programs are in <folder>/binaryen/bin afterward.
set -euo pipefail
BINDGEN=0.2.129 BINDGEN_SHA=82d12bb940e2d4e72e0d5605387fc1b8ca179044e012b620f0ce4e7440e8320e
BINARYEN=version_123 BINARYEN_SHA=e959f2170af4c20c552e9de3a0253704d6a9d2766e8fdb88e4d6ac4bae9388fe
folder=${1:?a folder for the tools} only=${2:-}

# Before anything is fetched: the app has to ask for the wasm-bindgen that is named here.
if [ "$only" != binaryen ]; then
  asked=$(python3 -c 'import tomllib; print(next(p["version"] for p in tomllib.load(open("Cargo.lock","rb"))["package"] if p["name"] == "wasm-bindgen"))')
  [ "$asked" = "$BINDGEN" ] || { echo "::error::Cargo.lock has wasm-bindgen $asked: update the version and checksum in site/tools.sh"; exit 1; }
fi
mkdir -p "$folder"
cd "$folder"

get() { # <address> <file> <sha256>
  curl -fsSL --retry 8 --retry-all-errors --connect-timeout 20 -o "$2" "$1"
  echo "$3  $2" | sha256sum -c
  tar -xzf "$2"
  rm "$2"
}
on_path() { if [ -n "${GITHUB_PATH:-}" ]; then echo "$1" >> "$GITHUB_PATH"; fi; }

if [ "$only" != binaryen ]; then
  bindgen=wasm-bindgen-$BINDGEN-x86_64-unknown-linux-musl
  get "https://github.com/rustwasm/wasm-bindgen/releases/download/$BINDGEN/$bindgen.tar.gz" bindgen.tar.gz "$BINDGEN_SHA"
  "$bindgen/wasm-bindgen" --version
  on_path "$PWD/$bindgen"
fi
get "https://github.com/WebAssembly/binaryen/releases/download/$BINARYEN/binaryen-$BINARYEN-x86_64-linux.tar.gz" binaryen.tar.gz "$BINARYEN_SHA"
ln -sfn "binaryen-$BINARYEN" binaryen
binaryen/bin/wasm-opt --version
[ -x binaryen/bin/wasm-split ] || { echo "::error::Binaryen $BINARYEN came without wasm-split"; exit 1; }
if [ "$only" != binaryen ]; then on_path "$PWD/binaryen-$BINARYEN/bin"; fi
