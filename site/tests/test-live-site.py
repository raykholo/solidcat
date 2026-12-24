#!/usr/bin/env python3
"""live-site.sh takes the newest site that went live. It says so when there's none, and it fails when GitHub can't be asked.

  python3 site/tests/test-live-site.py     needs bash; a small stand-in answers for gh
"""
import json, os, pathlib, subprocess, tempfile, unittest

SCRIPT = pathlib.Path(__file__).resolve().parent.parent / "live-site.sh"
# Answers as gh does with these -q filters. Each run: its number, whether it has the artifact, and whether its deploy succeeded.
GH = '''#!/usr/bin/env python3
import json, os, pathlib, sys
here = pathlib.Path(os.environ["STAND_IN"])
state, args = json.loads((here / "state.json").read_text()), sys.argv[1:]
with open(here / "asked", "a") as log: print(*args, file=log)
if state["down"] > 0:
    state["down"] -= 1
    (here / "state.json").write_text(json.dumps(state))
    sys.exit("no answer")
runs = {str(run["id"]): run for run in state["runs"]}
if args[:2] == ["run", "list"]: print(*runs, sep="\\n")
elif args[0] == "api": print(int(runs[args[1].split("/")[-2]]["artifact"]))
elif args[:2] == ["run", "view"]: print(int(runs[args[2]]["deployed"]))
elif args[:2] == ["run", "download"]:
    folder = pathlib.Path(args[args.index("-D") + 1])
    folder.mkdir(parents=True)
    (folder / "index.html").write_text(args[2])
'''


def run(number, artifact=True, deployed=True):
    return {"id": number, "artifact": artifact, "deployed": deployed}


class LiveSiteTest(unittest.TestCase):
    def ask(self, *runs, down=0, more=()):
        """The run whose site came, or None; what the script said, whether it succeeded, and what it asked GitHub."""
        with tempfile.TemporaryDirectory() as name:
            here = pathlib.Path(name)
            (here / "state.json").write_text(json.dumps({"runs": runs, "down": down}))
            for tool, text in {"gh": GH, "sleep": "#!/bin/sh\n"}.items():
                (here / tool).write_text(text)
                (here / tool).chmod(0o755)
            env = {**os.environ, "PATH": f"{here}{os.pathsep}{os.environ['PATH']}", "STAND_IN": name, "GITHUB_REPOSITORY": "someone/site"}
            done = subprocess.run(["bash", SCRIPT, here / "site", *more], env=env, capture_output=True, text=True)
            page = here / "site" / "index.html"
            return page.read_text() if page.exists() else None, done.stdout, done.returncode == 0, (here / "asked").read_text()

    def test_the_newest_that_went_live(self):
        got, said, good, _ = self.ask(run(5, artifact=False), run(4, deployed=False), run(3), run(2))
        self.assertEqual((got, good), ("3", True))
        self.assertIn("run 4 built site-live, but it didn't go live", said)

    def test_a_check_after_the_deploy_may_have_failed(self):
        *_, asked = self.ask(run(1))
        self.assertNotIn("--status", asked)

    def test_none(self):
        got, said, good, _ = self.ask(run(2, artifact=False), run(1, deployed=False))
        self.assertEqual((got, good), (None, True))
        self.assertIn("no recent run of pages.yml has site-live", said)

    def test_the_preview(self):
        got, _, good, asked = self.ask(run(7), more=("learn-preview.yml", "learn-preview"))
        self.assertEqual((got, good), ("7", True))
        self.assertIn("--workflow learn-preview.yml", asked)
        self.assertIn("-n learn-preview", asked)

    def test_github_answers_late_or_not_at_all(self):
        self.assertEqual(self.ask(run(1), down=2)[0], "1")
        got, _, good, _ = self.ask(run(1), down=99)
        self.assertEqual((got, good), (None, False))


if __name__ == "__main__":
    unittest.main()
