// SolidCat: downloads the app's wasm packed with Brotli (<file>.br, made by pack.mjs) and unpacks it. The host serves
// gzip at best, which is a third larger. index.html starts this file as a worker, so the page stays smooth;
// sw.js imports it for the updates it downloads itself. Both take the plain file when anything here fails.
//
// The decoder is brotli-dec-wasm 2.3.2 (MIT or Apache-2.0, LICENSE.txt); its script is below, with the exports taken off.
"use strict";
const solidcatBrotli = (() => {
class BrotliDecStream{__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,A.unregister(this),e}free(){const e=this.__destroy_into_raw();r.__wbg_brotlidecstream_free(e,0)}dec(e,_){const n=a(e,r.__wbindgen_malloc),s=o,R=r.brotlidecstream_dec(this.__wbg_ptr,n,s,_);if(R[2])throw T(R[1]);return BrotliStreamResult.__wrap(R[0])}decompress(e,_){const n=a(e,r.__wbindgen_malloc),s=o,R=r.brotlidecstream_decompress(this.__wbg_ptr,n,s,_);if(R[2])throw T(R[1]);return BrotliStreamResult.__wrap(R[0])}constructor(){const e=r.brotlidecstream_new();return this.__wbg_ptr=e>>>0,A.register(this,this.__wbg_ptr,this),this}total_out(){return r.brotlidecstream_total_out(this.__wbg_ptr)>>>0}}Symbol.dispose&&(BrotliDecStream.prototype[Symbol.dispose]=BrotliDecStream.prototype.free);class BrotliStreamResult{static __wrap(e){e=e>>>0;const _=Object.create(BrotliStreamResult.prototype);return _.__wbg_ptr=e,L.register(_,_.__wbg_ptr,_),_}__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,L.unregister(this),e}free(){const e=this.__destroy_into_raw();r.__wbg_brotlistreamresult_free(e,0)}get buf(){const e=r.__wbg_get_brotlistreamresult_buf(this.__wbg_ptr);var _=D(e[0],e[1]).slice();return r.__wbindgen_free(e[0],e[1]*1,1),_}get code(){return r.__wbg_get_brotlistreamresult_code(this.__wbg_ptr)}get input_offset(){return r.__wbg_get_brotlistreamresult_input_offset(this.__wbg_ptr)>>>0}set buf(e){const _=a(e,r.__wbindgen_malloc),n=o;r.__wbg_set_brotlistreamresult_buf(this.__wbg_ptr,_,n)}set code(e){r.__wbg_set_brotlistreamresult_code(this.__wbg_ptr,e)}set input_offset(e){r.__wbg_set_brotlistreamresult_input_offset(this.__wbg_ptr,e)}}Symbol.dispose&&(BrotliStreamResult.prototype[Symbol.dispose]=BrotliStreamResult.prototype.free);class DecompressStream{__destroy_into_raw(){const e=this.__wbg_ptr;return this.__wbg_ptr=0,g.unregister(this),e}free(){const e=this.__destroy_into_raw();r.__wbg_decompressstream_free(e,0)}decompress(e,_){const n=a(e,r.__wbindgen_malloc),s=o,R=r.decompressstream_decompress(this.__wbg_ptr,n,s,_);if(R[2])throw T(R[1]);return BrotliStreamResult.__wrap(R[0])}constructor(){const e=r.decompressstream_new();return this.__wbg_ptr=e>>>0,g.register(this,this.__wbg_ptr,this),this}total_out(){return r.decompressstream_total_out(this.__wbg_ptr)>>>0}}Symbol.dispose&&(DecompressStream.prototype[Symbol.dispose]=DecompressStream.prototype.free);function brotli_dec(t){const e=a(t,r.__wbindgen_malloc),_=o,n=r.brotli_dec(e,_);if(n[3])throw T(n[2]);var s=D(n[0],n[1]).slice();return r.__wbindgen_free(n[0],n[1]*1,1),s}function decompress(t){const e=a(t,r.__wbindgen_malloc),_=o,n=r.decompress(e,_);if(n[3])throw T(n[2]);var s=D(n[0],n[1]).slice();return r.__wbindgen_free(n[0],n[1]*1,1),s}function p(){return{__proto__:null,"./brotli_dec_wasm_bg.js":{__proto__:null,__wbg_Error_83742b46f01ce22d:function(e,_){return Error(d(e,_))},__wbg___wbindgen_throw_6ddd609b62940d55:function(e,_){throw new Error(d(e,_))},__wbg_error_a6fa202b58aa1cd3:function(e,_){let n,s;try{n=e,s=_,console.error(d(e,_))}finally{r.__wbindgen_free(n,s,1)}},__wbg_new_227d7c05414eb861:function(){return new Error},__wbg_stack_3b0d974bbf31e44f:function(e,_){const n=_.stack,s=B(n,r.__wbindgen_malloc,r.__wbindgen_realloc),R=o;I().setInt32(e+4,R,!0),I().setInt32(e+0,s,!0)},__wbindgen_init_externref_table:function(){const e=r.__wbindgen_externrefs,_=e.grow(4);e.set(0,void 0),e.set(_+0,void 0),e.set(_+1,null),e.set(_+2,!0),e.set(_+3,!1)}}}}const A=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(t=>r.__wbg_brotlidecstream_free(t>>>0,1)),g=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(t=>r.__wbg_decompressstream_free(t>>>0,1)),L=typeof FinalizationRegistry>"u"?{register:()=>{},unregister:()=>{}}:new FinalizationRegistry(t=>r.__wbg_brotlistreamresult_free(t>>>0,1));function D(t,e){return t=t>>>0,c().subarray(t/1,t/1+e)}let O=null;function I(){return(O===null||O.buffer.detached===!0||O.buffer.detached===void 0&&O.buffer!==r.memory.buffer)&&(O=new DataView(r.memory.buffer)),O}function d(t,e){return t=t>>>0,m(t,e)}let b=null;function c(){return(b===null||b.byteLength===0)&&(b=new Uint8Array(r.memory.buffer)),b}function a(t,e){const _=e(t.length*1,1)>>>0;return c().set(t,_/1),o=t.length,_}function B(t,e,_){if(_===void 0){const E=l.encode(t),f=e(E.length,1)>>>0;return c().subarray(f,f+E.length).set(E),o=E.length,f}let n=t.length,s=e(n,1)>>>0;const R=c();let i=0;for(;i<n;i++){const E=t.charCodeAt(i);if(E>127)break;R[s+i]=E}if(i!==n){i!==0&&(t=t.slice(i)),s=_(s,n,n=i+t.length*3,1)>>>0;const E=c().subarray(s+i,s+n),f=l.encodeInto(t,E);i+=f.written,s=_(s,n,i,1)>>>0}return o=i,s}function T(t){const e=r.__wbindgen_externrefs.get(t);return r.__externref_table_dealloc(t),e}let u=new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0});u.decode();const y=2146435072;let w=0;function m(t,e){return w+=e,w>=y&&(u=new TextDecoder("utf-8",{ignoreBOM:!0,fatal:!0}),u.decode(),w=e),u.decode(c().subarray(t,t+e))}const l=new TextEncoder;"encodeInto"in l||(l.encodeInto=function(t,e){const _=l.encode(t);return e.set(_),{read:t.length,written:_.length}});let o=0,M,r;function C(t,e){return r=t.exports,M=e,O=null,b=null,r.__wbindgen_start(),r}async function F(t,e){if(typeof Response=="function"&&t instanceof Response){if(typeof WebAssembly.instantiateStreaming=="function")try{return await WebAssembly.instantiateStreaming(t,e)}catch(s){if(t.ok&&_(t.type)&&t.headers.get("Content-Type")!=="application/wasm")console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve Wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n",s);else throw s}const n=await t.arrayBuffer();return await WebAssembly.instantiate(n,e)}else{const n=await WebAssembly.instantiate(t,e);return n instanceof WebAssembly.Instance?{instance:n,module:t}:n}function _(n){switch(n){case"basic":case"cors":case"default":return!0}return!1}}function h(t){if(r!==void 0)return r;t!==void 0&&(Object.getPrototypeOf(t)===Object.prototype?{module:t}=t:console.warn("using deprecated parameters for `initSync()`; pass a single object instead"));const e=p();t instanceof WebAssembly.Module||(t=new WebAssembly.Module(t));const _=new WebAssembly.Instance(t,e);return C(_,t)}async function N(t){if(r!==void 0)return r;t!==void 0&&(Object.getPrototypeOf(t)===Object.prototype?{module_or_path:t}=t:console.warn("using deprecated parameters for the initialization function; pass a single object instead")),t===void 0&&(t="unpack.wasm");const e=p();(typeof t=="string"||typeof Request=="function"&&t instanceof Request||typeof URL=="function"&&t instanceof URL)&&(t=fetch(t));const{instance:_,module:n}=await F(await t,e);return C(_,n)}return{start:N,BrotliDecStream};
})();

/** The unpacked bytes of `<url>.br` as a stream. `wire(arrived, total)` hears of every part that came over the line. */
async function solidcatUnpack(url, options, wire = () => {}) {
  const [response] = await Promise.all([fetch(url + ".br", options), solidcatBrotli.start({ module_or_path: new URL("unpack.wasm" + (self.solidcatStamp ?? self.location.search), self.location.href) })]);
  if (!response.ok || !response.body) throw new Error(`${url}.br: HTTP ${response.status}`);
  const total = Number(response.headers.get("Content-Length")) || 0;
  const source = response.body.getReader(), decoder = new solidcatBrotli.BrotliDecStream();
  let arrived = 0, part = new Uint8Array(0), at = 0, code = 2;
  wire(arrived, total);
  return new ReadableStream({
    async pull(controller) {
      for (;;) {
        // The decoder's answers: 1 it's the end, 2 it needs more input, 3 there's more to take out.
        if (code === 2 && at >= part.length) {
          const { done, value } = await source.read();
          if (done) throw new Error(`${url}.br ends too early`);
          part = value;
          at = 0;
          arrived += value.length;
          wire(arrived, total);
        }
        const result = decoder.dec(part.subarray(at), 1 << 20);
        const bytes = result.buf;
        code = result.code;
        at += result.input_offset;
        result.free();
        if (bytes.length) controller.enqueue(bytes);
        if (code === 1) {
          decoder.free();
          controller.close();
        }
        if (code === 1 || bytes.length) return;
      }
    },
    cancel(reason) {
      decoder.free();
      return source.cancel(reason);
    },
  });
}

/** The plain file as a stream, counted like the packed one. */
async function solidcatPlain(url, wire) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url}: HTTP ${response.status}`);
  // With the host's own packing the length isn't what arrives here, so there's no total to show.
  const total = response.headers.get("Content-Encoding") ? 0 : Number(response.headers.get("Content-Length")) || 0;
  let arrived = 0;
  wire(arrived, total);
  return response.body.pipeThrough(new TransformStream({ transform(bytes, out) { arrived += bytes.length; wire(arrived, total); out.enqueue(new Uint8Array(bytes)); } }));
}

/**
 * Keep a file for offline use while it arrives, where sw.js looks for it, so nobody downloads it twice, and the page has
 * no work with it. The file is named after its contents; a length other than the build's list gives means it isn't kept.
 */
function solidcatKeep(url) {
  let out, size = 0;
  const body = new ReadableStream({ start(controller) { out = controller; } }), base = new URL("./", self.location.href);
  const stored = (async () => {
    const build = await (await fetch(new URL("solidcat-build.json", base), { cache: "no-store" })).json();
    const listed = build.files.find((entry) => new URL(entry.file, base).href === url);
    if (!listed) return false;
    const cache = await caches.open(`solidcraft-app ${base.pathname} ${build.version}`);
    await cache.put(url, new Response(body, { headers: { "Content-Type": "application/wasm" } }));
    if (size === listed.size) return true;
    await cache.delete(url);
    return false;
  })().catch(() => false);
  return {
    add(bytes) { size += bytes.length; try { out.enqueue(bytes); } catch {} },
    end() { try { out.close(); } catch {} return stored; },
    fail(error) { try { out.error(error); } catch {} },
  };
}

if (typeof DedicatedWorkerGlobalScope === "function" && self instanceof DedicatedWorkerGlobalScope) {
  self.onmessage = async ({ data }) => {
    // halves.js asks for the plain file when the packed one has failed.
    const { url, plain, keep } = typeof data === "string" ? { url: data } : data, wire = (arrived, total) => self.postMessage({ arrived, total });
    const copy = keep ? solidcatKeep(url) : null;
    try {
      const reader = (await (plain ? solidcatPlain(url, wire) : solidcatUnpack(url, {}, wire))).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        copy?.add(value.slice());
        self.postMessage({ bytes: value }, [value.buffer]);
      }
      self.postMessage({ done: true });
      self.postMessage({ kept: copy ? await copy.end() : false });
    } catch (error) {
      copy?.fail(error);
      self.postMessage({ error: String((error && error.message) || error) });
    }
  };
}
