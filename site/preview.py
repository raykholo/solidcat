#!/usr/bin/env python3
"""Give the built page SolidCat's own title and link-preview tags (they come from SolidCraft's page), and the
messages that the app has stopped (stopped.html) and that this window can't keep it for offline use
(offline-note.html). The service worker only keeps files with the listed hashes, so the changed page's hash goes
into build.json and sw.js; with the old one it never installs."""
import hashlib, json, pathlib, re, sys
page = sys.argv[1]
URL = "https://raykholo.github.io/solidcat/"
TITLE = "SolidCat: SolidCraft with a cat"
DESC = "SolidCraft with a cat: the cat navigator, a cat theme, and a ginger cat who visits. The real SolidCraft runs in your browser."
IMG = URL + "og.png"
ALT = "SolidCat: SolidCraft with a cat"
tags = {
    ("name", "description"): DESC,
    ("property", "og:site_name"): "SolidCat",
    ("property", "og:title"): TITLE,
    ("property", "og:description"): DESC,
    ("property", "og:url"): URL,
    ("property", "og:image"): IMG,
    ("property", "og:image:width"): "1200",
    ("property", "og:image:height"): "630",
    ("property", "og:image:alt"): ALT,
    ("name", "twitter:title"): TITLE,
    ("name", "twitter:description"): DESC,
    ("name", "twitter:image"): IMG,
    ("name", "twitter:image:alt"): ALT,
}
s = open(page, encoding="utf-8").read()
s, n = re.subn(r"<title>[^<]*</title>", "<title>SolidCat</title>", s, count=1)
for (attr, key), value in tags.items():
    pat = re.compile(r'<meta\s+%s="%s"\s+content="[^"]*"\s*/?>' % (attr, re.escape(key)))
    tag = f'<meta {attr}="{key}" content="{value}">'
    s, n = pat.subn(tag, s, count=1)
    if not n:
        s = s.replace("</head>", f"  {tag}\n</head>", 1)
s = re.sub(r'<link\s+rel="canonical"\s+href="[^"]*"\s*/?>', f'<link rel="canonical" href="{URL}">', s)
if 'id = "solidcat_stopped"' not in s:
    s = s.replace("</head>", (pathlib.Path(__file__).parent / "stopped.html").read_text(encoding="utf-8") + "</head>", 1)
    assert "solidcat_stopped" in s, "the page has no </head>"
if 'id = "solidcat_offline_note"' not in s:
    s = s.replace("</head>", (pathlib.Path(__file__).parent / "offline-note.html").read_text(encoding="utf-8") + "</head>", 1)
    assert "solidcat_offline_note" in s, "the page has no </head>"
open(page, "w", encoding="utf-8").write(s)

site = pathlib.Path(page).parent
build = json.loads((site / "build.json").read_text(encoding="utf-8"))
old = next(f["sha256"] for f in build["files"] if f["file"] == "index.html")
new = hashlib.sha256(pathlib.Path(page).read_bytes()).hexdigest()
if new != old:
    # Another page is another build: the worker keeps one cache for each version.
    version = build["version"]
    renamed = version.rsplit("-", 1)[0] + "-" + hashlib.sha256((version + new).encode()).hexdigest()[:16]
    for name in ("build.json", "sw.js"):
        text = (site / name).read_text(encoding="utf-8")
        assert text.count(old) == 1 and version in text, f"{name} does not list the page as expected"
        (site / name).write_text(text.replace(old, new).replace(version, renamed), encoding="utf-8")
