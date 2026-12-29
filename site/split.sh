#!/usr/bin/env bash
# Cut a site's program in two (split.py): note what the start page calls, in a browser, then cut by that.
#   split.sh <site> <folder with binaryen's programs>     needs Chrome, and site/tests with its packages installed
set -euo pipefail
site=$(realpath "$1") tools=$(realpath "$2") here=$(realpath "$(dirname "$0")")
if compgen -G "$site/*_rest.wasm" >/dev/null; then echo "$site: cut already"; exit 0; fi
work=$(mktemp -d "$(dirname "$site")/split.XXXX")
trap 'rm -rf "$work"' EXIT
app=$(basename "$site"/*_bg.wasm)
cp -r "$site" "$work/noting"
rm -f "$work/noting"/*.br "$work/noting/$app"
"$tools/wasm-split" --instrument --all-features "$site/$app" -o "$work/noting/$app" --profile-export=solidcat_write_profile
# This copy has other bytes than its page lists, comes unpacked, and nobody keeps it.
python3 - "$work/noting/index.html" <<'PY'
import re, sys
path = sys.argv[1]
text = open(path, encoding="utf-8").read()
text = re.sub(r'(<link rel="preload"[^>]*_bg\.wasm"[^>]*?) integrity="[^"]*"', r"\1", text)
open(path, "w", encoding="utf-8").write(text)
PY
cp "$here/halves/record.mjs" "$here/tests/record-halves.mjs"
trap 'rm -rf "$work" "$here/tests/record-halves.mjs"' EXIT
(cd "$here/tests" && node record-halves.mjs "$work/noting" "$work/start.txt")
rm -rf "$work/noting"
python3 "$here/split.py" "$site" "$work/start.txt" "$tools"
