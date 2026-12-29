#!/usr/bin/env python3
"""Make the page around a built SolidCat its own. The cat is on its loading screen, the icons are SolidCat's, and there's none of
SolidCraft's logo or icon files. Also the service worker shows a new version's page at once: SolidCraft's holds a
launch back while it downloads an update (up to 24 s), and the tab stays blank for that long.

  shell.py <built site's folder>          change it, then check it
  shell.py --check <built site's folder>  only check it
  shell.py --before-split <folder>        change it only as far as split.py needs; pack.mjs and shell.py come after that
  shell.py --keep <folder>                leave a site that is finished as it is, byte for byte; finish any other

It works on finished sites, so a page fix needs no new app build. Everything it replaces must be there: when
SolidCraft renames a file or rewrites the page, this stops the deploy instead of leaving SolidCraft's logo in.
"""
import hashlib, json, pathlib, re, sys

HERE = pathlib.Path(__file__).resolve().parent
# The worker of an earlier deploy asks for build.json before it shows anything, and shows the network's page when
# there is none. So the list has another name, and nobody waits for that worker's download one last time.
BUILD = "solidcat-build.json"
STOCK = re.compile(r"solidcraft-mark|io\.tangencylabs|loading-logo|(?:Loading|alt=\"|\"name\": \")\s*SolidCraft\b|SolidCraft failed to start", re.I)
STOCK_ICONS = {  # sha256 of SolidCraft's own icon exports and mark, should a renamed copy come along
    line.split()[0] for line in (HERE / "stock-marks.txt").read_text(encoding="utf-8").splitlines() if line and not line.startswith("#")
}

LEARN = "https://raykholo.github.io/solidcat/learn-preview/"
LEARN_TITLE = "Learn CAD in your browser"
LEARN_TEXT = "Short lessons for people who have never used CAD, one step at a time, in SolidCat. A preview: nothing to install."
LEARN_ALT = "An orange cube with a green check mark, and the words: Learn CAD in your browser"
LEARN_CARD = {
    "description": LEARN_TEXT,
    "og:title": LEARN_TITLE, "og:description": LEARN_TEXT, "og:url": LEARN,
    "og:image": LEARN + "learn-card.png", "og:image:width": "1200", "og:image:height": "630", "og:image:alt": LEARN_ALT,
    "twitter:title": LEARN_TITLE, "twitter:description": LEARN_TEXT, "twitter:image": LEARN + "learn-card.png", "twitter:image:alt": LEARN_ALT,
}


def once(text, old, new, where):
    found = text.count(old)
    if found != 1:
        sys.exit(f"::error::{where}: expected once, found {found} times: {old[:90]!r}")
    return text.replace(old, new)


def cut(text, start, end, new, where):
    """Replace from the only `start` through the first `end` after it."""
    if text.count(start) != 1:
        sys.exit(f"::error::{where}: expected once, found {text.count(start)} times: {start[:90]!r}")
    a = text.index(start)
    b = text.find(end, a)
    if b < 0:
        sys.exit(f"::error::{where}: no {end!r} after {start[:90]!r}")
    return text[:a] + new + text[b + len(end):]


def page(site):
    path = site / "index.html"
    s = path.read_text(encoding="utf-8")
    s = cut(s, '  <div id="solidcraft_loading">', "</p>\n  </div>\n", (HERE / "loading.html").read_text(encoding="utf-8"), "index.html")
    s = cut(s, "  <script>\n    // The loading screen's numbers", "</script>\n", (HERE / "loading-progress.html").read_text(encoding="utf-8"), "index.html")
    s, n = re.subn(r'<link rel="stylesheet" href="\./loading-[0-9a-f]+\.css"[^>]*>', '''<style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #fdf8f0; color-scheme: light dark; }
    @media (prefers-color-scheme: dark) { html, body { background: #16162a; } }
    #solidcraft_canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; }
  </style>''', s)
    if n != 1:
        sys.exit("::error::index.html: no loading style sheet to replace")
    if '<style id="solidcat_loading">' in s:
        s = cut(s, '  <style id="solidcat_loading">', "</style>\n", "", "index.html")
    s = cut(s, "  <script>\n    // The loading screen opens in the app's tone", "</script>\n", "", "index.html")
    s = once(s, '<meta name="theme-color" content="#343840">', '<meta name="theme-color" content="#fdf8f0" media="(prefers-color-scheme: light)">\n'
             '  <meta name="theme-color" content="#16162a" media="(prefers-color-scheme: dark)">', "index.html")
    s = once(s, '<meta name="color-scheme" content="dark light">', '<meta name="color-scheme" content="light dark">', "index.html")
    s = once(s, "the icons are the Linux exports of the app mark", "the icons are SolidCat's own", "index.html")
    s = once(s, 'href="icons/32x32/io.tangencylabs.solidcraft.png"', 'href="icons/solidcat-32.png"', "index.html")
    s = once(s, 'href="icons/256x256/io.tangencylabs.solidcraft.png"', 'href="icons/solidcat-256.png"', "index.html")
    # The page keeps its own download of a new version too, not only the first visit's: the worker shows an update's
    # page before the update is kept. The lock makes the worker wait for this download instead of starting another.
    s = once(s, "      if (!navigator.serviceWorker.controller) {\n", "      {\n", "index.html")
    s = once(s, "          keeping.push(response.then((r) => r.ok && r.url.endsWith(\".wasm\") && keepForWorker(r.clone())).catch(() => {}));\n",
             """          const target = new URL(String(args[0] instanceof Request ? args[0].url : args[0]), location.href).href;
          if (!target.endsWith(".wasm")) return response;
          const kept = response.then(async (r) => {
            if (!r.ok) return;
            const copy = r.clone();
            if (await caches.match(r.url)) return copy.body?.cancel();
            await keepForWorker(copy);
          }).catch(() => {});
          keeping.push(navigator.locks ? navigator.locks.request(`fetching ${target}`, () => kept) : kept);
""", "index.html")
    s = s.replace("build.json", BUILD)
    path.write_text(s, encoding="utf-8")


def files(site):
    """Rename the icons. Drop SolidCraft's logo and the other files the page no longer loads. Returns {old: new or None}."""
    moved = {f"icons/{n}x{n}/io.tangencylabs.solidcraft.png": f"icons/solidcat-{n}.png" for n in (32, 256, 512)}
    for old, new in moved.items():
        (site / old).rename(site / new)
        (site / old).parent.rmdir()
    for pattern in ("solidcraft-mark.svg", "loading-logo.svg", "loading-*.css"):
        found = list(site.glob(pattern))
        # The app's own build script may have replaced or dropped the two logos already; the check at the end finds any left.
        if pattern == "loading-*.css" and not found:
            sys.exit(f"::error::{pattern}: not in the site; has SolidCraft renamed it?")
        for path in found:
            moved[path.name] = None
            path.unlink()
    path = site / "manifest.webmanifest"
    manifest = json.loads(path.read_text(encoding="utf-8"))
    manifest.update({
        "name": "SolidCat", "short_name": "SolidCat", "background_color": "#fdf8f0", "theme_color": "#fdf8f0",
        "icons": [{"src": f"icons/solidcat-{n}.png", "sizes": f"{n}x{n}", "type": "image/png"} for n in (32, 256, 512)],
    })
    path.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return moved


def worker(site, moved):
    build = json.loads((site / "build.json").read_text(encoding="utf-8"))
    kept = []
    for entry in build["files"]:
        name = moved.get(entry["file"], entry["file"])
        if name is not None:
            data = (site / name).read_bytes()
            kept.append({"file": name, "sha256": hashlib.sha256(data).hexdigest(), "size": len(data)})
    kept.sort(key=lambda entry: entry["file"])
    s = (site / "sw.js").read_text(encoding="utf-8")
    s = once(s, "    await drop(name, async () => !(await whole(name)) || ((await has(name, RETIRED)) && !(await inUse()).has(name)));\n",
             "    // SolidCat: a page can use a version that isn't kept as a whole yet.\n"
             "    await drop(name, async () => !(await inUse()).has(name) && (!(await whole(name)) || (await has(name, RETIRED))));\n", "sw.js")
    s = once(s, "if (await cache.match(url(file))) return;\n",
             "// SolidCat: the page may be downloading this file itself, and keeps it then (index.html).\n"
             "          await navigator.locks.request(`fetching ${url(file)}`, { mode: \"shared\" }, () => {});\n"
             "          if (await cache.match(url(file))) return;\n", "sw.js")
    # Versions that keep the plugin runtime and the cat's drawing once they're used: a page whose version isn't kept
    # as a whole yet gets them from the network, like its other files.
    offline = "      return now || new Response(\"This part of the app needs the internet"
    if "OPTIONAL_LIST" in s:
        s = once(s, offline, "      const net = now || (await whole(build)) ? null : await fetch(event.request).catch(() => null);\n"
                 "      if (net) return net;\n" + offline, "sw.js")
    # From the version with language files on, the worker keeps the one in use as well.
    languages = "" if "keep(build.version, build.files);" in s else ", build.languages"
    if "keep(build.version, build.files, build.languages, build.optional);" in s:
        languages += ", build.optional"
    s = cut(s, f"  const download = keep(build.version, build.files{languages});\n", "  return page ? [page, name] : [kept, CACHE];\n", """\
  // SolidCat: show the new version's page and its loading screen at once. The page gets the files
  // that aren't kept yet from the network, and the new worker, which the browser installs meanwhile, keeps them all.
  const name = CACHE_PREFIX + build.version;
  const page = await within(NAVIGATE_TIMEOUT_MS, using(name, async () => {
    const cache = await caches.open(name);
    let first = await cache.match(url("index.html"));
    if (!first) {
      const { sha256 } = build.files.find((f) => f.file === "index.html");
      const [body, headers] = await download("index.html", sha256, "no-cache");
      first = new Response(body, { headers });
      await cache.put(url("index.html"), first.clone());
    }
    await started(event.resultingClientId, name);
    return first;
  }));
  return page ? [page, name] : [kept, CACHE];
""", "sw.js")
    s = once(s, "const UPDATE_TIMEOUT_MS = 20000;\n", "", "sw.js")
    s = s.replace("build.json", BUILD)
    stamp(site, build["version"], kept, s)
    (site / "build.json").unlink()


def stamp(site, version, kept, s):
    """Write the worker and the list with a version of their own, so browsers see the change."""
    digest = hashlib.sha256((json.dumps(kept) + s).encode()).hexdigest()[:16]
    version = version.rsplit("-", 1)[0] + "-" + digest
    lines = [i for i, line in enumerate(s.split("\n")) if line.startswith("/* @build */ const VERSION = ")]
    if len(lines) != 1:
        sys.exit("::error::sw.js: no build line")
    rows = s.split("\n")
    # The languages beside the page (id, file, and hash of each), in versions that have them.
    # Then the files only some visits use (file, hash, and group of each), in versions that list them.
    lists = re.search(r", LANGUAGES = (\[.*?\])(?:, OPTIONAL = (\[.*\]))?;$", rows[lines[0]])
    extra = {name: json.loads(text) for name, text in zip(("languages", "optional"), lists.groups()) if text} if lists else {}
    also = "".join(f", {name.upper()} = {json.dumps(entries, separators=(',', ':'))}" for name, entries in extra.items())
    rows[lines[0]] = f"/* @build */ const VERSION = {json.dumps(version)}, FILES = {json.dumps(kept, separators=(',', ':'))}{also};"
    (site / "sw.js").write_text("\n".join(rows), encoding="utf-8")
    build = {"version": version, "files": kept, **extra}
    (site / BUILD).write_text(json.dumps(build, separators=(",", ":")), encoding="utf-8")
    print(f"{site}: version {version}, {len(kept)} files kept")


def kept_already(s):
    return once(s, "            const copy = r.clone();\n", "            if (r.solidcatKept) return r.solidcatKept; // unpack.js keeps it\n            const copy = r.clone();\n", "index.html")


def packed(site):
    """The app comes over the line packed with Brotli (pack.mjs made the file), on a page that shell.py made before too."""
    app = only_app(site)
    if not app.with_name(app.name + ".br").is_file():
        sys.exit(f"::error::{app.name}.br is missing: run pack.mjs on the site first")
    for name in ("unpack.js", "unpack.wasm"):
        (site / name).write_bytes((HERE / "unpack" / name).read_bytes())
    path = site / "index.html"
    s = path.read_text(encoding="utf-8")
    first = "  <script>\n    // Offline use and updates (sw.js"
    s = once(s, first, (HERE / "unpack-page.html").read_text(encoding="utf-8") + first, "index.html")
    # The app reads this link for the file's name. A media query that never matches keeps the browser from loading it.
    s, n = re.subn(r'<link rel="preload" (?=href="[^"]*_bg\.wasm")', '<link rel="preload" media="not all" ', s)
    if n != 1:
        sys.exit(f"::error::index.html: expected one preload of the app, found {n}")
    # An unpacked answer has no address of its own.
    s = once(s, "const keepForWorker = async (response) => {", "const keepForWorker = async (response, address) => {", "index.html")
    s = once(s, "file = response.url.slice(base.href.length);", "file = address.slice(base.href.length);", "index.html")
    s = once(s, "if (!response.url.startsWith(base.href) ||", "if (!address.startsWith(base.href) ||", "index.html")
    s = once(s, "await cache.put(response.url, new Response(body, { headers: response.headers }));",
             'await cache.put(address, new Response(body, { headers: { "Content-Type": response.headers.get("Content-Type") || "application/wasm" } }));', "index.html")
    s = kept_already(s)
    s = once(s, "if (await caches.match(r.url)) return", "if (await caches.match(target)) return", "index.html")
    s = once(s, "await keepForWorker(copy);", "await keepForWorker(copy, target);", "index.html")
    path.write_text(s, encoding="utf-8")
    build = listed(site)
    s = (site / "sw.js").read_text(encoding="utf-8")
    s = once(s, 'const RETIRE = VERSION === "dev";\n', 'const RETIRE = VERSION === "dev";\nif (!RETIRE) importScripts("unpack.js"); // SolidCat: solidcatUnpack\n', "sw.js")
    s = once(s, "async function download(file, sha256, mode, signal) {\n", """\
async function download(file, sha256, mode, signal) {
  // SolidCat: the app from an earlier version that had the same one, else packed with Brotli, a third less over the
  // line; then the plain file.
  if (/_(bg|rest|whole)\\.wasm$/.test(file)) {
    const packed = async () => new Response(await solidcatUnpack(url(file), { signal }));
    for (const source of [() => caches.match(url(file)), packed]) {
      const body = await source().then((response) => response?.arrayBuffer()).catch(() => null);
      signal?.throwIfAborted();
      if (body && hex(await crypto.subtle.digest("SHA-256", body)) === sha256) return [body, new Headers({ "Content-Type": "application/wasm" })];
    }
  }
""", "sw.js")
    stamp(site, build["version"], build["files"], s)


def listed(site):
    """The list of kept files, with the page as it is now."""
    build = json.loads((site / BUILD).read_text(encoding="utf-8"))
    data = (site / "index.html").read_bytes()
    for entry in build["files"]:
        if entry["file"] == "index.html":
            entry.update(sha256=hashlib.sha256(data).hexdigest(), size=len(data))
    return build


def refresh(site):
    """Give a page that shell.py made earlier today's loading screen and scripts."""
    path = site / "index.html"
    old = s = path.read_text(encoding="utf-8")
    for start, end, name in (
        ("  <!-- SolidCat's loading screen: everything", "</p>\n  </div>\n", "loading.html"),
        ("  <script>\n    // SolidCat's loading numbers", "</script>\n", "loading-progress.html"),
        ("  <script>\n    // SolidCat's download, packed", "</script>\n", "unpack-page.html"),
    ):
        if start in s:
            s = cut(s, start, end, (HERE / name).read_text(encoding="utf-8").replace("build.json", BUILD), "index.html")
        elif name != "unpack-page.html":  # packed() adds that one
            sys.exit(f"::error::index.html: nothing of {name} to refresh")
    # Pages packed before unpack.js kept the file itself.
    if "r.solidcatKept" not in s and "            const copy = r.clone();\n" in s and "SolidCat's download, packed" in s:
        s = kept_already(s)
    changed = s != old
    for name in ("unpack.js", "unpack.wasm"):
        data = (HERE / "unpack" / name).read_bytes()
        if (site / name).exists() and (site / name).read_bytes() != data:
            (site / name).write_bytes(data)
            changed = True
    if changed:
        path.write_text(s, encoding="utf-8")
        build = listed(site)
        stamp(site, build["version"], build["files"], (site / "sw.js").read_text(encoding="utf-8"))


def stamp_of(site, name):
    """A short stamp of a helper file, and of the file it loads itself."""
    also = {"unpack.js": "unpack.wasm", "programs-ahead.js": "programs-ahead.json", "pipelines-ahead.js": "pipelines-ahead.json"}.get(name)
    data = b"".join((site / file).read_bytes() for file in (name, also) if file and (site / file).is_file())
    return hashlib.sha256(data).hexdigest()[:10]


HELPERS = ("compute-worker.js", "programs-ahead.js", "pipelines-ahead.js", "unpack.js")
HELPERS_START, HELPERS_END = '  <script id="solidcat_helpers">\n', "  </script>\n"
# The first script of the page that starts a worker: the app's own in versions that have it, else the download's.
FIRST_WORKERS = ('  <script id="solidcraft_programs_ahead">\n', "  <script>\n    // SolidCat's download, packed")
IMPORTS = re.compile(r'if \(!RETIRE\) (?:\{ self\.solidcatStamp = [^}]*\}|importScripts\("unpack\.js"\);)')


def helpers(site):
    """
    The page and the service worker as they ask for the helper files: with a stamp of their contents. These files keep
    their names from version to version, and a browser holds on to a file for ten minutes (GitHub Pages). Without the
    stamp, whoever had SolidCat open just before an update got the new page with the last version's helpers.
    """
    stamps = {name: stamp_of(site, name) for name in HELPERS if (site / name).is_file()}
    script = f"""{HELPERS_START}    // The workers' files keep their names from version to version, and the browser may still hold the last version's.
    // So the page asks for each with a stamp of its contents.
    (() => {{
      const stamps = {json.dumps(stamps)}, Plain = window.Worker, here = new URL("./", location.href).href;
      if (!Plain) return;
      window.Worker = class Worker extends Plain {{
        constructor(address, options) {{
          const url = new URL(address, document.baseURI), stamp = url.href.startsWith(here) && !url.search && stamps[url.href.slice(here.length)];
          if (stamp) url.search = stamp;
          super(stamp ? url : address, options);
        }}
      }};
    }})();
{HELPERS_END}"""
    page = (site / "index.html").read_text(encoding="utf-8")
    if HELPERS_START in page:
        page = cut(page, HELPERS_START, HELPERS_END, "", "index.html")
    first = next((start for start in FIRST_WORKERS if start in page), FIRST_WORKERS[-1])
    page = once(page, first, script + first, "index.html")
    sw = (site / "sw.js").read_text(encoding="utf-8")
    sw, n = IMPORTS.subn(lambda m: f'if (!RETIRE) {{ self.solidcatStamp = "?{stamps["unpack.js"]}"; importScripts("unpack.js?{stamps["unpack.js"]}"); }}', sw)
    if n != 1:
        sys.exit(f"::error::sw.js: expected to load unpack.js once, found {n}")
    return page, sw


def stamped(site):
    page, sw = helpers(site)
    if page == (site / "index.html").read_text(encoding="utf-8") and sw == (site / "sw.js").read_text(encoding="utf-8"):
        return
    (site / "index.html").write_text(page, encoding="utf-8")
    build = listed(site)
    stamp(site, build["version"], build["files"], sw)


def card(site):
    """The Learn preview is a page of its own, so a link to it shows its own title, text, and picture."""
    if not (site / "learn-preview.txt").exists():
        return
    path = site / "index.html"
    old = s = path.read_text(encoding="utf-8")
    for key, value in LEARN_CARD.items():
        kind = "property" if key.startswith("og:") else "name"
        s, n = re.subn(rf'<meta {kind}="{key}" content="[^"]*">', lambda _: f'<meta {kind}="{key}" content="{value}">', s)
        if n != 1:
            sys.exit(f"::error::index.html: expected one {key}, found {n}")
    s = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{LEARN}">', s)
    (site / "learn-card.png").write_bytes((HERE / "learn-card.png").read_bytes())
    if s != old:
        path.write_text(s, encoding="utf-8")
        build = listed(site)
        stamp(site, build["version"], build["files"], (site / "sw.js").read_text(encoding="utf-8"))


def only_app(site):
    found = list(site.glob("*_bg.wasm"))
    if len(found) != 1:
        sys.exit(f"::error::{site}: expected one app wasm, found {len(found)}")
    return found[0]


def wrong(site):
    """What keeps a site from being finished: something of SolidCraft's logo or icons, a list that isn't true, or a missing file."""
    bad = []
    for path in sorted(p for p in site.rglob("*") if p.is_file()):
        name = path.relative_to(site).as_posix()
        if name.startswith("learn-preview/"):
            continue  # a site of its own, checked by itself
        if STOCK.search(name):
            bad.append(f"{name}: a file of SolidCraft's")
        data = path.read_bytes()
        if hashlib.sha256(data).hexdigest() in STOCK_ICONS:
            bad.append(f"{name}: SolidCraft's logo or icon")
        if path.suffix in {".html", ".js", ".css", ".svg", ".webmanifest", ".json", ".txt"}:
            for number, line in enumerate(data.decode("utf-8", "replace").split("\n"), 1):
                hit = STOCK.search(line) if len(line) < 20000 or name == BUILD else None
                if hit:
                    bad.append(f"{name}:{number}: {hit.group(0)}")
    build = json.loads((site / BUILD).read_text(encoding="utf-8"))
    if len(build.get("languages", [])) != len(list((site / "languages").glob("*"))):
        bad.append(f"languages: {BUILD} doesn't list every language file")
    for entry in [*build["files"], *build.get("languages", []), *build.get("optional", [])]:
        path = site / entry["file"]
        if entry["file"].endswith("_whole.wasm") and path.with_name(path.name + ".br").is_file() and not path.exists():
            continue  # there only packed (main)
        if not path.is_file() or hashlib.sha256(path.read_bytes()).hexdigest() != entry["sha256"]:
            bad.append(f"{entry['file']}: not the file {BUILD} lists")
    if json.dumps(build["version"]) not in (site / "sw.js").read_text(encoding="utf-8"):
        bad.append("sw.js: another version than " + BUILD)
    if re.search(r"(?<!solidcat-)build\.json", (site / "index.html").read_text(encoding="utf-8")):
        bad.append(f"index.html: asks for build.json, which is {BUILD} here")
    if 'id="solidcat_nap"' not in (site / "index.html").read_text(encoding="utf-8"):
        bad.append("index.html: no cat on the loading screen")
    for name in ("unpack.js", "unpack.wasm", only_app(site).name + ".br"):
        if not (site / name).is_file():
            bad.append(f"{name}: missing, so the app would come unpacked")
    if (site / "unpack.js").is_file() and helpers(site) != tuple((site / name).read_text(encoding="utf-8") for name in ("index.html", "sw.js")):
        bad.append("index.html, sw.js: a helper file's stamp isn't its contents'")
    halves = list(site.glob("*_rest.wasm"))
    if halves and f"'./halves.js?{stamp_of(site, 'halves.js')}'" not in only_app(site).with_name(only_app(site).name.replace("_bg.wasm", ".js")).read_text(encoding="utf-8"):
        bad.append("the app doesn't ask for halves.js with its stamp")
    if len(halves) > 1 or (halves and not all((site / name).is_file() for name in ("halves.js", halves[0].name + ".br", halves[0].name.replace("_rest.", "_whole.") + ".br"))):
        bad.append("the app is cut in two, but its parts aren't all here")
    return bad


def check(site):
    """SolidCraft's logo and icons are nowhere in the site, and the worker's list is true."""
    bad = wrong(site)
    for line in bad:
        print(f"::error::{line}")
    if bad:
        sys.exit(1)
    print(f"{site}: SolidCat's own page, nothing of SolidCraft's logo")


def main():
    only_check, before, keep = (sys.argv[1:2] == [option] for option in ("--check", "--before-split", "--keep"))
    site = pathlib.Path(sys.argv[2 if only_check or before or keep else 1])
    if keep and (site / BUILD).exists():
        why = wrong(site)
        if not why:
            print(f"{site}: finished already, left as it is")
            return
        print(f"{site}: not finished ({why[0]})")
    if not only_check:
        if (site / BUILD).exists():
            print(f"{site}: has SolidCat's page already")
            refresh(site)
        else:
            page(site)
            worker(site, files(site))
        if before:
            return
        if not (site / "unpack.js").exists():
            packed(site)
        card(site)
        stamped(site)
        # The whole program comes packed or not at all (unpack-page.html takes the halves then): 230 MB less to host.
        for file in site.glob("*_whole.wasm"):
            if file.with_name(file.name + ".br").is_file():
                file.unlink()
    check(site)


if __name__ == "__main__":
    main()
