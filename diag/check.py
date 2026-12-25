# Runs the recording of WebGPU pipelines on a finished site and says how long each step takes and where it stops.
import importlib.util, sys, time
from pathlib import Path
sp = importlib.util.spec_from_file_location("w", Path(__file__).with_name("rec.py")); w = importlib.util.module_from_spec(sp); sp.loader.exec_module(w)
site, extra, limit = Path(sys.argv[1]), sys.argv[3:], int(sys.argv[2])
w.PIPELINES_TIME_LIMIT = limit; t = time.time()
def say(*a): print(f"{time.time() - t:6.1f} s", *a, flush=True)
note = """;(() => { const log = window.__log = []; const at = () => Math.round(performance.now());
for (const k of ["error", "warn"]) { const r = console[k]; console[k] = (...a) => { log.push([at(), k, String(a[0]).slice(0, 300)]); r.apply(console, a); }; }
addEventListener("error", (e) => log.push([at(), "page error", String(e.message).slice(0, 300)]));
addEventListener("unhandledrejection", (e) => log.push([at(), "rejected", String(e.reason).slice(0, 300)]));
const ask = GPUAdapter.prototype.requestDevice; GPUAdapter.prototype.requestDevice = async function (o) { const d = await ask.call(this, o); log.push([at(), "device"]);
  d.lost.then((l) => log.push([at(), "device lost", l.reason, l.message.slice(0, 300)])); d.addEventListener("uncapturederror", (e) => log.push([at(), "gpu error", e.error.message.slice(0, 300)])); return d; };
window.__frames = 0; const f = () => { window.__frames++; requestAnimationFrame(f); }; requestAnimationFrame(f);
})()"""
w.NOTE_PIPELINES += note
# Who destroys the device, and what is asked of it last.
w.NOTE_PIPELINES += """;(() => { const at = () => Math.round(performance.now()), log = window.__log; const real = GPUDevice.prototype.destroy;
GPUDevice.prototype.destroy = function () { log.push([at(), "destroy called", new Error().stack.slice(0, 900)]); if (!KEEP) real.call(this); };
for (const n of ["requestAdapter"]) { const r = GPU.prototype[n]; GPU.prototype[n] = function (o) { log.push([at(), n, JSON.stringify(o ?? null), new Error().stack.split("\\n")[2]?.slice(0, 160)]); return r.call(this, o); }; }
for (const n of ["createBuffer", "createTexture"]) { const r = GPUDevice.prototype[n]; let sum = 0; GPUDevice.prototype[n] = function (o) { sum++; window["__" + n] = [sum, at(), JSON.stringify(o).slice(0, 200)]; return r.call(this, o); }; }
})()""".replace("KEEP", "true" if "keep" in extra else "false")
if "draw" in extra: w.NOTE_PIPELINES = w.NOTE_PIPELINES.replace("GPUQueue.prototype.submit = () => {};", "")
extra = [e for e in extra if e not in ("keep", "draw")]
real = w.Tab.eval
def ev(self, script):
    b = time.time()
    try: return real(self, script)
    finally:
        if time.time() - b > 5: say("slow step", round(time.time() - b, 1), script[:110])
w.Tab.eval = ev
seen = {"n": 0}
rs = w.settle
def settle(tab, *a, **k):
    r = rs(tab, *a, **k); seen["n"] += 1
    say("settled", seen["n"], real(tab, "[window.__programs.links.length, window.__frames, JSON.stringify(window.__log.splice(0)), JSON.stringify([window.__createBuffer, window.__createTexture])]")); return r
w.settle = settle
RealChrome = w.Chrome
class Chrome(RealChrome):
    def __init__(self, exe, args, deadline): super().__init__(exe, [*args, *extra], deadline)
    def __exit__(self, *a):
        # What the page knows once a step has stopped, asked over a connection of its own.
        self.deadline = time.monotonic() + 15
        try: say("at the end", real(self.tab(), "[window.__programs.links.length, window.__frames, document.visibilityState, JSON.stringify(window.__log)]"))
        except Exception as e: say("the page doesn't answer any more:", repr(e)[:200])
        return super().__exit__(*a)
w.Chrome = Chrome
try:
    c = w.record_pipelines(site, w.find_chrome()); say("pipelines", len(c["pipelines"]), "start", c["start"])
except Exception as e: say("stopped:", repr(e)[:300])
