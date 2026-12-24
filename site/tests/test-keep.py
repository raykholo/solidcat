#!/usr/bin/env python3
"""A finished site stays as it is when pack.mjs and shell.py run on it again. That holds for two halves and for one file.

  python3 site/tests/test-keep.py     needs node; the sites are small stand-ins, made here
"""
import hashlib, json, pathlib, subprocess, sys, tempfile, unittest

SITE = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(SITE))
import shell

NAME = "solidcraft-web-0123456789abcdef"
AHEAD = shell.FIRST_WORKERS[0] + "  </script>\n"


def run(*command):
    done = subprocess.run([str(part) for part in command], capture_output=True, text=True)
    if done.returncode:
        raise AssertionError(done.stdout + done.stderr)


def pack(site):
    run("node", SITE / "pack.mjs", site)


def finish(site, *options):
    run(sys.executable, SITE / "shell.py", *options, site)


def contents(site):
    return {path.relative_to(site).as_posix(): path.read_bytes() for path in site.rglob("*") if path.is_file()}


def make(site, halves, ahead):
    """A site as shell.py left it before the helper files had stamps."""
    part = lambda name: (SITE / name).read_text(encoding="utf-8")
    page = ("<html>\n" + (AHEAD if ahead else "") + part("loading.html") + part("unpack-page.html")
            + "  <script>\n    // Offline use and updates (sw.js)\n  </script>\n"
            + part("loading-progress.html").replace("build.json", shell.BUILD) + "</html>\n")
    (site / "index.html").write_text(page, encoding="utf-8")
    for name in ("unpack.js", "unpack.wasm"):
        (site / name).write_bytes((SITE / "unpack" / name).read_bytes())
    script = "export default 1;\n"
    for kind in ("bg", "rest", "whole") if halves else ("bg",):
        (site / f"{NAME}_{kind}.wasm").write_bytes(f"the {kind} part ".encode() * 5000)
    if halves:
        (site / "halves.js").write_bytes((SITE / "halves" / "halves.js").read_bytes())
        script = f"import {{ halves }} from './halves.js?{shell.stamp_of(site, 'halves.js')}';\n" + script
    (site / f"{NAME}.js").write_text(script, encoding="utf-8")
    (site / "sw.js").write_text('/* @build */ const VERSION = "1.0-0", FILES = [];\nconst RETIRE = VERSION === "dev";\n'
                                'if (!RETIRE) importScripts("unpack.js"); // SolidCat: solidcatUnpack\n', encoding="utf-8")
    listed = ["index.html", *sorted(path.name for path in site.glob(f"{NAME}*"))]
    files = [{"file": name, "sha256": hashlib.sha256((site / name).read_bytes()).hexdigest(), "size": (site / name).stat().st_size} for name in listed]
    (site / shell.BUILD).write_text(json.dumps({"version": "1.0-0", "files": files}), encoding="utf-8")


class KeepTest(unittest.TestCase):
    def each(self):
        for halves in (True, False):
            for ahead in (True, False):
                with self.subTest(halves=halves, ahead=ahead), tempfile.TemporaryDirectory() as folder:
                    site = pathlib.Path(folder)
                    make(site, halves, ahead)
                    pack(site)
                    yield site, halves

    def test_a_second_time_changes_nothing(self):
        for site, halves in self.each():
            finish(site)
            first = contents(site)
            self.assertIn(shell.HELPERS_START, first["index.html"].decode())
            self.assertEqual(f"{NAME}_whole.wasm.br" in first, halves)
            self.assertNotIn(f"{NAME}_whole.wasm", first)
            for options in ((), ("--keep",)):
                pack(site)
                finish(site, *options)
                self.assertEqual(contents(site), first)

    def test_keep_finishes_what_is_not_finished(self):
        for site, _ in self.each():
            before = contents(site)
            finish(site, "--keep")
            self.assertNotEqual(contents(site), before)
            finish(site, "--check")

    def test_keep_leaves_an_older_loading_screen(self):
        for site, _ in self.each():
            finish(site)
            page = site / "index.html"
            page.write_text(page.read_text(encoding="utf-8").replace("SolidCat is waking up", "SolidCat wakes up"), encoding="utf-8")
            build = shell.listed(site)
            shell.stamp(site, build["version"], build["files"], (site / "sw.js").read_text(encoding="utf-8"))
            older = contents(site)
            finish(site, "--keep")
            self.assertEqual(contents(site), older)
            finish(site)
            self.assertIn("SolidCat is waking up", page.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
