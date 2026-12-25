# Records the finished site's list as the build does, twice, and prints a checksum of what is in it, whatever the order.
import hashlib, importlib.util, json, sys, time
from pathlib import Path
sp = importlib.util.spec_from_file_location("w", Path(__file__).with_name("rec.py")); w = importlib.util.module_from_spec(sp); sp.loader.exec_module(w)
def sum_of(l):
    out = set()
    for p in l["pipelines"]:
        x = dict(p["wanted"])
        for s in ("vertex", "fragment", "compute"):
            if x.get(s): x[s] = {**x[s], "module": l["shaders"][x[s]["module"]]}
        y = p["layout"]
        if isinstance(y, int):
            y = dict(l["layouts"][y]); y["bindGroupLayouts"] = [None if g is None else l["groups"][g] for g in y["bindGroupLayouts"]]
        out.add(json.dumps([p["kind"], x, y], sort_keys=True))
    about = json.dumps([l["start"], *(l[k] for k in ("canvas", "adapter", "features", "limits"))], sort_keys=True)
    return hashlib.sha256("\n".join([about, *sorted(out)]).encode()).hexdigest()[:20]
w.PIPELINES_TIME_LIMIT = 240
if sys.argv[1].endswith(".json"): print("RESULT whole list", sum_of(json.load(open(sys.argv[1])))); sys.exit()

CANVAS = """;(() => { const to = GPUCanvasContext.prototype, own = new WeakMap();
to.configure = function (o) { own.set(this, { o }); }; to.unconfigure = function () { own.delete(this); }; to.getConfiguration = function () { return own.get(this)?.o ?? null; };
to.getCurrentTexture = function () { const at = own.get(this), { width, height } = this.canvas; if (!at.t || at.t.width !== width || at.t.height !== height)
  at.t = at.o.device.createTexture({ size: [Math.max(width, 1), Math.max(height, 1)], format: at.o.format, usage: at.o.usage ?? 16, viewFormats: at.o.viewFormats ?? [] }); return at.t; };
})()"""
VULKAN = ["--use-vulkan=swiftshader", "--enable-features=Vulkan"]
LOG = ["--enable-logging=stderr", "--log-level=0", "--vmodule=*/gpu/*=1"]
note, chrome, null = w.NOTE_PIPELINES, w.Chrome, w.subprocess.DEVNULL
for name, add, flags in (("as it is", "", []), ("canvas stand-in", CANVAS, []), ("vulkan flags", "", VULKAN), ("canvas and vulkan", CANVAS, VULKAN)):
    t = time.time(); w.NOTE_PIPELINES = note + add; log = open(f"/tmp/chrome-{len(name)}.log", "w+"); w.subprocess.DEVNULL = log
    w.Chrome = lambda exe, args, deadline: chrome(exe, [*args, *flags, *LOG], deadline)
    try: l = w.record_pipelines(Path(sys.argv[1]), w.find_chrome()); print("RESULT", name, len(l["pipelines"]), "start", l["start"], sum_of(l), round(time.time() - t), "s", flush=True)
    except Exception as e: print("RESULT", name, "stopped:", repr(e)[:300], round(time.time() - t), "s", flush=True)
    log.seek(0); lines = [x.strip()[:330] for x in log if "CONSOLE" not in x and any(k in x.lower() for k in ("gpu", "lost", "crash", "dawn", "vulkan", "signal", "fatal", "shared_image", "memory"))]
    for x in lines[:14] + ["..."] + lines[-14:]: print("CHROME", name, "|", x, flush=True)
