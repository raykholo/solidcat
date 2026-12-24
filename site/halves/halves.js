// SolidCat: the app's program comes in two halves (split.py cuts it). The first holds what the start page calls and is
// all a first visit waits for. The second follows at once in the background. Clicks and keys count once it's here.
// The app's own script calls this instead of loading the program itself. The page does, and so does the Forms worker.
const TRIES = 2, AGAIN = "solidcat-whole-start", KINDS = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "contextmenu",
  "touchstart", "touchmove", "touchend", "touchcancel", "keydown", "keyup", "wheel", "paste", "copy", "cut", "dragover", "drop", "beforeinput", "input"];
const page = typeof window === "object", state = (globalThis.solidcatHalves = { missing: [], arrived: 0, total: 0 });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const mb = (n) => Math.round(n / 1e6);

/**
 * Whether the app may need any part of the program at once: this browser has something of SolidCat's, which it opens
 * with, or the address asks for something (`?sample`). What sites add to links they pass on asks for nothing.
 */
async function known() {
  if ([...new URLSearchParams(location.search).keys()].some((key) => !/^(utm_\w+|fbclid|gclid|ref)$/.test(key))) return true;
  try {
    if (sessionStorage.getItem(AGAIN) === "1" || localStorage.length > 0) return true;
    return ((await indexedDB.databases?.()) || []).length > 0;
  } catch { return true; }
}

/** The second half's bytes, from a kept copy, else packed, else plain. A worker unpacks them, so the page stays smooth. */
async function open(url, plain, keep) {
  const kept = globalThis.caches && (await caches.match(url).catch(() => null));
  if (kept) { keep(); return kept; }
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("unpack.js", url));
    let out = null;
    const fail = (why) => { worker.terminate(); const error = new Error(why); if (out) out.error(error); else reject(error); };
    worker.onerror = (e) => { e.preventDefault(); fail(e.message || "unpack.js didn't start"); };
    worker.onmessage = ({ data }) => {
      if (data.error) return fail(data.error);
      if (data.total !== undefined) { state.arrived = data.arrived; state.total = data.total || state.total; dispatchEvent(new Event("solidcat-half")); }
      if (data.bytes) return out.enqueue(data.bytes);
      if (data.done) return out.close();
      if ("kept" in data) { keep(); return worker.terminate(); }
      if (!out) resolve(new Response(new ReadableStream({ start(c) { out = c; }, cancel() { worker.terminate(); } }), { headers: { "Content-Type": "application/wasm" } }));
    };
    worker.postMessage({ url, plain, keep: !!navigator.serviceWorker });
  });
}

/** The second half, compiled. Two tries by itself, then `ask` waits until somebody wants another. */
async function second(url, ask, keep) {
  for (let n = 1; ; n++) {
    try { return await WebAssembly.compileStreaming(await open(url, n % 2 === 0, keep)); }
    catch (error) {
      console.warn(`SolidCat's second half, try ${n}: ${error?.message || error}`);
      if (n % TRIES) await pause(1500);
      else await ask(error);
    }
  }
}

/** What the page says while something waits for the second half, and when it can't be had. */
function notice() {
  const box = document.createElement("div");
  box.id = "solidcat_half";
  box.setAttribute("role", "status");
  box.style.cssText = "position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:10;box-sizing:border-box;max-width:min(440px,calc(100vw - 32px));padding:14px 18px;border-radius:14px;border:1px solid #a07850;background:#fdf8f0;color:#33261a;font:15px/1.45 system-ui,sans-serif;box-shadow:0 6px 24px #0003";
  if (matchMedia("(prefers-color-scheme: dark)").matches) Object.assign(box.style, { background: "#24243c", color: "#f4ead9" });
  const text = document.createElement("p");
  text.style.margin = "0";
  box.append(text);
  let failed = false;
  const draw = () => {
    if (failed || !box.isConnected) return;
    text.textContent = state.total ? `Loading the rest of SolidCat: ${mb(state.arrived)} of ${mb(state.total)} MB. What you clicked opens right after.` : "Loading the rest of SolidCat. What you clicked opens right after.";
  };
  addEventListener("solidcat-half", draw);
  return {
    box,
    wait() { if (!failed && !box.isConnected) document.body.append(box); draw(); },
    ask(error) {
      failed = true;
      box.setAttribute("role", "alert");
      const memory = error instanceof RangeError || /memory/i.test(String(error?.message));
      text.textContent = memory ? "This device doesn't have enough free memory for all of SolidCat. Close other tabs or apps, then try again."
        : "SolidCat couldn't load completely. Check your internet connection, then try again.";
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = "Try again";
      button.style.cssText = "margin-top:10px;padding:8px 16px;border:0;border-radius:9px;background:#a8480c;color:#fff;font:inherit;cursor:pointer";
      box.append(button);
      document.body.append(box);
      return new Promise((resolve) => {
        const again = () => { removeEventListener("online", again); button.remove(); failed = false; box.setAttribute("role", "status"); state.arrived = 0; draw(); resolve(); };
        button.addEventListener("click", again);
        addEventListener("online", again);
      });
    },
    gone() { removeEventListener("solidcat-half", draw); box.remove(); },
  };
}

/** Hold clicks and keys. The last one counts when the second half is here: whoever clicks again has changed their mind. */
function hold(shown) {
  let last = [];
  const listen = (e) => {
    if (!e.isTrusted || shown.box.contains(e.target)) return;
    e.stopImmediatePropagation();
    if (e.cancelable && e.type !== "pointerdown") e.preventDefault();
    if (e.type === "pointerdown" || (e.type === "keydown" && !e.repeat)) last = [];
    if (e instanceof MouseEvent && !(e instanceof WheelEvent) && !(globalThis.DragEvent && e instanceof DragEvent)) last.push([e.target, new e.constructor(e.type, e)]);
    else if (e instanceof KeyboardEvent) last.push([e.target, new KeyboardEvent(e.type, e)]);
    else if (globalThis.TouchEvent && e instanceof TouchEvent) last.push([e.target, new TouchEvent(e.type, { bubbles: true, cancelable: true, composed: true, touches: [...e.touches], targetTouches: [...e.targetTouches], changedTouches: [...e.changedTouches] })]);
    document.documentElement.style.cursor = "progress";
    if (/down$|^touchstart$/.test(e.type)) shown.wait();
  };
  for (const kind of KINDS) addEventListener(kind, listen, { capture: true, passive: false });
  return () => {
    for (const kind of KINDS) removeEventListener(kind, listen, { capture: true });
    document.documentElement.style.cursor = "";
    const press = last.find(([, e]) => e.type === "pointerdown");
    if (press) press[0].dispatchEvent(new PointerEvent("pointermove", press[1]));
    for (const [target, event] of last) target.dispatchEvent(event);
  };
}

/**
 * Hold the lock `name` until the answer is called. It may be called before the lock is there: another tab can have it,
 * and a kept copy comes at once. Then the lock is given back as soon as it comes. Otherwise the service worker would wait for this page.
 */
export function holding(name) {
  let over = false, end = () => {};
  navigator.locks?.request(name, () => (over ? undefined : new Promise((resolve) => { end = resolve; }))).catch(() => {});
  return () => { over = true; end(); };
}

/**
 * Load the program: `load(source, imports)` is the script's own loader for the first half at `source`, `address` the
 * second half's file beside this one. Resolves to the first half once the app may start.
 */
export async function halves(load, source, imports, address) {
  // This browser gets the program whole (split.py WHOLE). The page takes that back when it had to load the first half.
  if (globalThis.solidcatWhole) source = await source;
  if (globalThis.solidcatWhole) {
    const loaded = await load(source, imports);
    state.here = performance.now();
    return loaded;
  }
  const url = new URL(address, import.meta.url).href, whole = !page || (await known()), shown = page ? notice() : null;
  state.both = page && whole;
  let table = null;
  const missing = (index) => {
    state.missing.push([index, Math.round(performance.now())]);
    if (page) { try { sessionStorage.setItem(AGAIN, "1"); } catch {} state.anew = true; }
    throw new Error(`SolidCat's second half isn't here yet (${index})`);
  };
  imports.placeholder = new Proxy({}, { get: (_, index) => (...args) => (table && state.here ? table.get(Number(index))(...args) : missing(index)) });
  // The service worker keeps the second half too. It waits for this download, so the file isn't fetched twice.
  let storing;
  const stored = new Promise((resolve) => { storing = resolve; }), free = page ? holding(`fetching ${url}`) : () => {};
  const arrived = () => { free(); storing(); };
  const ask = (error) => { arrived(); return shown ? shown.ask(error) : Promise.reject(error); };
  const early = whole ? (globalThis.solidcatSecondHalf ? Promise.resolve(globalThis.solidcatSecondHalf) : second(url, ask, () => arrived())) : null;
  early?.catch(() => {});
  const { instance, module } = await load(await source, imports);
  const holes = WebAssembly.Module.imports(module).filter((entry) => entry.module === "placeholder").length;
  table = Object.values(instance.exports).find((entry) => entry instanceof WebAssembly.Table && entry.length === holes);
  if (!table) throw new Error("the two halves of SolidCat don't fit together");
  let rest = null;
  const here = (early || second(url, ask, () => arrived())).then(async (compiled) => {
    for (;;) {
      try { await WebAssembly.instantiate(compiled, { primary: instance.exports }); break; }
      catch (error) { if (!shown) throw error; await shown.ask(error); }
    }
    rest = compiled;
    state.here = performance.now();
  });
  here.catch(() => {});
  if (page) {
    // The Forms worker gets both halves from the page, once they're here.
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function (data, ...more) {
      if (!data || data.module !== module) return post.call(this, data, ...more);
      here.then(() => post.call(this, { ...data, second: rest }, ...more)).catch(() => {});
    };
  }
  if (whole) { await here; shown?.gone(); }
  else {
    const release = hold(shown);
    // Scripts and tools wait too: window.solidcraft.request answers once everything is here.
    let made;
    Object.defineProperty(window, "solidcraft", { configurable: true, enumerable: true, get: () => made, set: (app) => {
      const request = app?.request;
      if (request && !state.here) app.request = (...args) => here.then(() => request.apply(app, args));
      made = app;
    } });
    here.then(() => {
      // The start page needed something too early. Nothing was typed or clicked yet, so it starts anew with everything.
      if (state.anew) return stored.then(() => location.reload());
      shown.gone();
      release();
      dispatchEvent(new Event("solidcat-whole"));
    });
  }
  return { instance, module };
}
