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

for n in (1, 2):
    t = time.time()
    try: l = w.record_pipelines(Path(sys.argv[1]), w.find_chrome()); print("RESULT", n, len(l["pipelines"]), "start", l["start"], sum_of(l), round(time.time() - t), "s", flush=True)
    except Exception as e: print("RESULT", n, "stopped:", repr(e)[:300], round(time.time() - t), "s", flush=True)
