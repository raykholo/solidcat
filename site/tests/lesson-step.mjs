// lesson-step.mjs <page address> <out folder> [width] [height]: a fresh profile opens Learn, starts lesson 1, says it has a mouse (or, in a Learn that doesn't ask, goes on),
// and turns the block. The pictures show the first screen and the second step. Exit 1 on an error of the page.
import { chromium } from '@playwright/test';import fs from 'node:fs';
const [,,url,out,width='1280',height='800']=process.argv;fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-webgpu','--use-angle=metal']});
const p=await b.newPage({viewport:{width:+width,height:+height},colorScheme:'light'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(url);await p.waitForFunction(()=>typeof window.solidcraft?.request==='function',null,{timeout:90000});await p.waitForTimeout(3000);
await p.screenshot({path:out+'/first-screen.png'});
const req=(m,a={})=>p.evaluate(([m,a])=>window.solidcraft.request(m,a).then(r=>r,()=>null),[m,a]);
const at=h=>req('ui.at',{handle:h}),shot=n=>p.screenshot({path:`${out}/${n}.png`});
// The app names a plugin's buttons by their words.
const all=async()=>[...new Set((JSON.stringify(await req('ui.handles')).match(/"(?:[^"\\]|\\.){1,160}"/g)??[]).map(x=>JSON.parse(x)))];
const panel=async()=>(await all()).filter(h=>/^dialog:button::/.test(h));
const press=async words=>{const hs=await panel(),word=words.split('|').find(w=>hs.some(h=>h.replace('dialog:button::','').trim().startsWith(w)))??words,h=hs.find(h=>h.replace('dialog:button::','').trim().startsWith(word));if(!h)throw new Error('no button '+word);await click(h)};
const click=async h=>{let a;for(let i=0;i<50&&!a;i++){a=await at(h);if(!a){await p.mouse.move(650+i%7,440);await p.waitForTimeout(100)}}if(!a)throw new Error('not on screen: '+h);
 await p.mouse.move(a[0],a[1],{steps:5});await p.waitForTimeout(150);await p.mouse.down();await p.waitForTimeout(60);await p.mouse.up();await p.waitForTimeout(3000)};
await click((await all()).find(h=>/learn|lesson/i.test(h)));await shot('lesson-0');console.log('start:',(await panel()).join(' '));
for(const [i,word] of (process.env.PRESS??'Start,Mouse|Next').split(',').entries()){await press(word);await shot('lesson-press-'+(i+1));console.log('after',word+':',(await panel()).join(' '))}
// Step 1: hold the right button on the block and drag.
await p.mouse.move(700,430,{steps:5});await p.mouse.down({button:'right'});await p.mouse.move(800,460,{steps:20});await p.mouse.up({button:'right'});await p.waitForTimeout(5000);
console.log('page errors',errs.length);await shot('lesson-1-step-2');await b.close();process.exit(errs.length?1:0);
