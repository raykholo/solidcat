#!/usr/bin/env python3
"""split.py, pack.mjs, and shell.py make a cut site with nothing missing. Running the last two again changes nothing.

  python3 site/tests/test-split.py     needs node; the site and wasm-split are small stand-ins, made here
"""
import base64, gzip, importlib.util, json, pathlib, re, subprocess, sys, tempfile, unittest

HERE = pathlib.Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("keep", HERE / "test-keep.py")
keep = importlib.util.module_from_spec(spec)
spec.loader.exec_module(keep)
shell, OLD = keep.shell, keep.NAME

# It cuts after a third.
WASM_SPLIT = '''#!/usr/bin/env python3
import pathlib, sys
args = sys.argv[1:]
data = pathlib.Path(args[0]).read_bytes()
profile = next(arg for arg in args if arg.startswith("--profile=")).removeprefix("--profile=")
assert pathlib.Path(profile).read_bytes() == b"what the start page calls"
at = len(data) // 3
pathlib.Path(args[args.index("-o1") + 1]).write_bytes(data[:at])
pathlib.Path(args[args.index("-o2") + 1]).write_bytes(data[at:])
'''
APP = """export default async function __wbg_init(module_or_path) {
    const { instance, module } = await __wbg_load(await module_or_path, imports);
}
"""
FORMS = """      const { glue, wasm, module } = event.data || {};
      const script = appFile(glue);
"""


def make(site):
    keep.make(site, False, False)
    (site / f"{OLD}.js").write_text(APP, encoding="utf-8")
    (site / "compute-worker.js").write_text(FORMS, encoding="utf-8")
    page = site / "index.html"
    head = f"""<link rel="modulepreload" href="./{OLD}.js" crossorigin="anonymous" integrity="sha384-old">
<link rel="preload" media="not all" href="./{OLD}_bg.wasm" crossorigin="anonymous" integrity="sha384-old" as="fetch" type="application/wasm">
<script type="module">
import init, * as bindings from './{OLD}.js';
const wasm = await init({{ module_or_path: './{OLD}_bg.wasm' }});
</script>
"""
    page.write_text(page.read_text(encoding="utf-8").replace("<html>\n", "<html>\n" + head), encoding="utf-8")
    build = shell.listed(site)
    build["files"] += [{"file": "compute-worker.js", "sha256": "", "size": 0}]
    (site / shell.BUILD).write_text(json.dumps(build), encoding="utf-8")


def split(folder, site):
    tools = folder / "tools"
    tools.mkdir()
    (tools / "wasm-split").write_text(WASM_SPLIT)
    (tools / "wasm-split").chmod(0o755)
    (folder / "start.txt").write_text(base64.b64encode(gzip.compress(b"what the start page calls")).decode())
    return subprocess.run([sys.executable, str(HERE.parent / "split.py"), str(site), str(folder / "start.txt"), str(tools)], capture_output=True, text=True)


class SplitTest(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder, self.site = pathlib.Path(folder.name), pathlib.Path(folder.name) / "site"
        self.site.mkdir()
        make(self.site)
        self.program = (self.site / f"{OLD}_bg.wasm").read_bytes()

    def test_cut_packed_and_finished(self):
        done = split(self.folder, self.site)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)
        name = shell.only_app(self.site).name.removesuffix("_bg.wasm")
        self.assertNotEqual(name, OLD)
        # Nothing of the program is lost: the halves together are the stand-in's bytes, and the whole one is the old file.
        self.assertEqual(b"".join((self.site / f"{name}_{part}.wasm").read_bytes() for part in ("bg", "rest")), self.program)
        self.assertEqual((self.site / f"{name}_whole.wasm").read_bytes(), self.program)

        keep.pack(self.site)
        keep.finish(self.site)
        first = keep.contents(self.site)
        for part in ("bg.wasm", "bg.wasm.br", "rest.wasm", "rest.wasm.br", "whole.wasm.br"):
            self.assertIn(f"{name}_{part}", first)
        self.assertNotIn(f"{name}_whole.wasm", first)
        self.assertFalse([file for file in first if OLD in file])

        page, script = first["index.html"].decode(), first[f"{name}.js"].decode()
        self.assertIn(f"module_or_path: `./{name}_${{window.solidcatWhole ? 'whole' : 'bg'}}.wasm`", page)
        self.assertLess(page.index("window.solidcatWhole = "), page.index('<script type="module">'))
        self.assertIn(f"halves(__wbg_load, module_or_path, imports, './{name}_rest.wasm')", script)
        listed = {entry["file"] for entry in json.loads(first[shell.BUILD])["files"]}
        self.assertLessEqual({f"{name}_{part}.wasm" for part in ("bg", "rest", "whole")} | {"halves.js", "compute-worker.js", "index.html"}, listed)
        self.assertEqual(first["sw.js"].decode().count("const OTHERS = "), 1)
        self.assertIn("solidcatSecondHalf = second", first["compute-worker.js"].decode())

        for options in ((), ("--keep",)):
            keep.pack(self.site)
            keep.finish(self.site, *options)
            self.assertEqual(keep.contents(self.site), first)

    def test_a_cut_site_is_not_cut_again(self):
        self.assertEqual(split(self.folder, self.site).returncode, 0)
        before = keep.contents(self.site)
        (self.folder / "tools" / "wasm-split").unlink()
        (self.folder / "tools").rmdir()
        done = split(self.folder, self.site)
        self.assertNotEqual(done.returncode, 0)
        self.assertRegex(done.stderr, re.escape("cut already"))
        self.assertEqual(keep.contents(self.site), before)


if __name__ == "__main__":
    unittest.main()
