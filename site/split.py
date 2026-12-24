#!/usr/bin/env python3
"""Cut a finished SolidCat's program in two, so a first visit waits only for what the start page calls (halves/halves.js).

  split.py <site after shell.py --before-split, or a finished one> <recording> <folder with wasm-split>

The recording says which functions the start page calls: record.mjs makes it in a browser, from a copy of exactly this
program that notes them (wasm-split --instrument). It fits no other build. Run pack.mjs and shell.py on the site afterward.
"""
import base64, gzip, hashlib, json, pathlib, re, subprocess, sys

import shell

HERE = pathlib.Path(__file__).resolve().parent
once = shell.once

# Browsers that get the program whole, as before: Firefox compiles it anew on every visit, and two parts take it 0.5 to 1 s
# longer than one (measured on 2026-12-24). A pattern for navigator.userAgent; the page and the service worker use it.
WHOLE = r"/firefox\//i"


def main():
    site, recording, tools = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
    if list(site.glob("*_rest.wasm")):
        sys.exit("::error::this site's program is cut already")
    app = shell.only_app(site)
    base = app.name.removesuffix("_bg.wasm")
    profile = site.parent / "start.prof"
    profile.write_bytes(gzip.decompress(base64.b64decode(recording.read_text())))
    first, rest = site.parent / "first.wasm", site.parent / "rest.wasm"
    subprocess.run([tools / "wasm-split", app, "--all-features", f"--profile={profile}", "-o1", first, "-o2", rest], check=True)
    if first.stat().st_size > app.stat().st_size / 2:
        sys.exit(f"::error::the first half is {first.stat().st_size} bytes: the recording has far too much in it")

    script = (site / f"{base}.js").read_text(encoding="utf-8")
    script = once(script, "    const { instance, module } = await __wbg_load(await module_or_path, imports);\n",
                  f"    const {{ instance, module }} = await halves(__wbg_load, module_or_path, imports, './{base}_rest.wasm');\n", f"{base}.js")
    (site / "halves.js").write_bytes((HERE / "halves" / "halves.js").read_bytes())
    # With a stamp of its contents: its name stays, and a browser may still hold the last version's (shell.helpers).
    script = f"import {{ halves }} from './halves.js?{shell.stamp_of(site, 'halves.js')}';\n" + script
    # Files are named after their contents, and a copy kept from another version is used by its name. So the cut app has a name of its own.
    digest = hashlib.sha256()
    for part in (first.read_bytes(), rest.read_bytes(), script.encode()):
        digest.update(hashlib.sha256(part).digest())
    name = f"solidcraft-web-{digest.hexdigest()[:16]}"
    app.rename(site / f"{name}_whole.wasm")
    if (site / f"{base}_bg.wasm.br").exists():
        (site / f"{base}_bg.wasm.br").rename(site / f"{name}_whole.wasm.br")
    (site / f"{base}.js").unlink()
    first.rename(site / f"{name}_bg.wasm")
    rest.rename(site / f"{name}_rest.wasm")
    (site / f"{name}.js").write_text(script.replace(base, name), encoding="utf-8")

    path = site / "compute-worker.js"
    s = once(path.read_text(encoding="utf-8"), "const { glue, wasm, module } = event.data || {};\n",
             "const { glue, wasm, module, second } = event.data || {};\n"
             "      if (second instanceof WebAssembly.Module) self.solidcatSecondHalf = second; // SolidCat: halves.js\n"
             "      else if (module instanceof WebAssembly.Module) self.solidcatWhole = true;\n", "compute-worker.js")
    path.write_text(s, encoding="utf-8")

    path = site / "index.html"
    s = path.read_text(encoding="utf-8")
    integrity = "sha384-" + base64.b64encode(hashlib.sha384((site / f"{name}.js").read_bytes()).digest()).decode()
    s, n = re.subn(rf'(href="\./{base}\.js"[^>]*? integrity=")[^"]*"', lambda m: f'{m[1]}{integrity}"', s)
    if n != 1:
        sys.exit(f"::error::index.html: expected the app's script with its checksum once, found {n}")
    s = re.sub(rf'(<link rel="preload"[^>]*href="[^"]*{base}_bg\.wasm"[^>]*?) integrity="[^"]*"', r"\1", s)
    s = once(s, f"module_or_path: './{base}_bg.wasm'", f"module_or_path: `./{base}_${{window.solidcatWhole ? 'whole' : 'bg'}}.wasm`", "index.html")
    s = once(s, '<script type="module">\nimport init', f'<script>window.solidcatWhole = {WHOLE}.test(navigator.userAgent); // the program in one file, not in two halves</script>\n'
             '<script type="module">\nimport init', "index.html")
    path.write_text(s.replace(base, name), encoding="utf-8")

    build = json.loads((site / shell.BUILD).read_text(encoding="utf-8"))
    kept = {entry["file"].replace(base, name) for entry in build["files"]} | {f"{name}_rest.wasm", f"{name}_whole.wasm", "halves.js"}
    files = []
    for file in sorted(kept):
        data = (site / file).read_bytes()
        files.append({"file": file, "sha256": hashlib.sha256(data).hexdigest(), "size": len(data)})
    worker = (site / "sw.js").read_text(encoding="utf-8")
    # A finished site's worker takes the packed file for the app; now there are three.
    if '  if (file.endsWith("_bg.wasm")) {\n' in worker:
        worker = once(worker, '  if (file.endsWith("_bg.wasm")) {\n', '  if (/_(bg|rest|whole)\\.wasm$/.test(file)) {\n', "sw.js")
    worker = once(worker, 'const RETIRE = VERSION === "dev";\n', f"""const RETIRE = VERSION === "dev";
// SolidCat: a browser keeps the program whole or in two halves, whichever its page loads (split.py).
const OTHERS = {WHOLE}.test(navigator.userAgent) ? /_(bg|rest)\\.wasm$/ : /_whole\\.wasm$/;
for (let i = FILES.length; i--; ) if (OTHERS.test(FILES[i].file)) FILES.splice(i, 1);
""", "sw.js")
    shell.stamp(site, build["version"], files, worker)
    for file in site.rglob("*"):
        if file.is_file() and file.suffix in {".html", ".js", ".json"} and base in file.read_text(encoding="utf-8", errors="replace"):
            sys.exit(f"::error::{file.relative_to(site)} still names the uncut app")
    print(f"{name}: first half {(site / f'{name}_bg.wasm').stat().st_size / 1e6:.1f} MB, second {(site / f'{name}_rest.wasm').stat().st_size / 1e6:.1f} MB, unpacked")


main()
