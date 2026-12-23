// cat-looks.mjs <page address> <out folder>: a fresh profile opens the ribbon's Cat looks panel, tries every look and
// "Surprise me", and reloads. The choice must be there again. Exit 1 if anything is missing.
import { chromium } from '@playwright/test';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
const [,,url,out]=process.argv;fs.mkdirSync(out,{recursive:true});
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'cat-looks-'));
const c=await chromium.launchPersistentContext(profile,{channel:'chrome',args:['--enable-unsafe-webgpu','--use-angle=metal'],viewport:{width:1600,height:1000},colorScheme:'light'});
const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
const LOOKS=['default','tabby','tuxedo','calico','persian','scottish-fold'];let bad=0;
const check=(ok,text)=>{console.log(ok?'OK  ':'FAIL',text);if(!ok)bad++};
const req=(m,a={})=>p.evaluate(([m,a])=>window.solidcraft.request(m,a).then(r=>({ok:r}),e=>({error:String(e)})),[m,a]);
const start=async()=>{await p.goto(url);await p.waitForFunction(()=>typeof window.solidcraft?.request==='function',null,{timeout:90000});await p.waitForTimeout(3000);await p.keyboard.press('Control+n');await p.waitForTimeout(2500)};
const at=async h=>{for(let i=0;i<40;i++){const a=(await req('ui.at',{handle:h})).ok;if(a)return a;await p.mouse.move(700+i%7,640);await p.waitForTimeout(100)}};
const click=async h=>{const a=await at(h);if(!a)return false;await p.mouse.move(a[0],a[1]);await p.waitForTimeout(120);await p.mouse.click(a[0],a[1]);await p.waitForTimeout(500);return true};
const worn=async()=>{const r=(await req('ui.prefs')).ok??{};const q=r.preferences??r;return [q.cat_coat,q.cat_chonk]};
await start();
await p.evaluate(()=>{window.__gap=0;let last=performance.now();const f=t=>{window.__gap=Math.max(window.__gap,t-last);last=t;requestAnimationFrame(f)};requestAnimationFrame(f)});
check(await click('ribbon:cat:looks'),'the ribbon has the Cat looks button');
check(!!await at('cat_looks:default'),'one click opens the panel');await p.waitForTimeout(1200);
console.log('     longest pause while it opened:',Math.round(await p.evaluate(()=>window.__gap)),'ms');
await p.screenshot({path:out+'/looks-1open.png'});
for(const id of LOOKS.slice(1).concat('default')){const hit=await click('cat_looks:'+id);const w=await worn();check(hit&&w[0]===id,`a click wears ${id}`);await p.waitForTimeout(400);await p.screenshot({path:`${out}/looks-2${id}.png`})}
const before=await worn();check(await click('cat_looks:surprise'),'Surprise me is there');const picked=await worn();
check(picked[0]!==before[0],`Surprise me changed the look: ${picked}`);await p.screenshot({path:out+'/looks-3surprise.png'});
await p.waitForTimeout(4000);await start();const again=await worn();
check(again[0]===picked[0]&&Math.abs(again[1]-picked[1])<1e-3,`after a reload the cat still is ${again}`);await p.screenshot({path:out+'/looks-4reloaded.png'});
check(errs.length===0,`page errors: ${errs.length} ${errs[0]??''}`);
await c.close();fs.rmSync(profile,{recursive:true,force:true});process.exit(bad?1:0);
