#!/usr/bin/env bash
# Cut a built site's program in two on GitHub's build machine, for pages.yml and learn-preview.yml (halves/README.md).
#   halves.sh <site> <folder tools.sh put the tools in>
# The site may come straight from the build or be finished already, and one that is cut stays as it is. Run pack.mjs and
# then shell.py on it afterward.
set -euo pipefail
site=$(realpath "$1") here=$(realpath "$(dirname "$0")")
mkdir -p "$2"
tools=$(realpath "$2")
if compgen -G "$site/*_rest.wasm" > /dev/null; then echo "$site: cut already"; exit 0; fi
if [ ! -f "$site/solidcat-build.json" ]; then python3 "$here/shell.py" --before-split "$site"; fi
if [ ! -x "$tools/binaryen/bin/wasm-split" ]; then bash "$here/tools.sh" "$tools" binaryen; fi
# The browsers that note what the start page calls (Chrome, Firefox, and WebKit) have no graphics card here and draw in software.
(cd "$here/tests" && PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm ci --no-audit --no-fund && npx playwright install --with-deps firefox webkit)
# Firefox and WebKit have WebGL only with a screen, if a virtual one, and Mesa's software graphics.
sudo apt-get install -y -q xvfb libgl1-mesa-dri libegl1 libegl-mesa0 libgles2 > /dev/null
SOFTWARE=1 /usr/bin/time -v xvfb-run -a "$here/split.sh" "$site" "$tools/binaryen/bin"
rm -rf "$here/tests/node_modules"
