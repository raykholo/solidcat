// learn-open.mjs <page address> <out folder> [button text]: a fresh profile clicks Learn once. The course must be open, with no
// question in between, within 20 s. Exit 1 if a dialog came up or nothing opened.
import { chromium } from '@playwright/test';import fs from 'node:fs';
const [,,url,out]=process.argv;fs.mkdirSync(out,{recursive:true});
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-webgpu','--use-angle=metal']});
const p=await b.newPage({viewport:{width:1400,height:900},colorScheme:'light'});const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(url);await p.waitForFunction(()=>typeof window.solidcraft?.request==='function',null,{timeout:90000});await p.waitForTimeout(3000);
const req=(m,a={})=>p.evaluate(([m,a])=>window.solidcraft.request(m,a).then(r=>({ok:r}),e=>({error:String(e)})),[m,a]);
const handles=async()=>[...new Set((JSON.stringify(await req('ui.handles')).match(/"(?:[^"\\]|\\.){1,160}"/g)??[]).map(x=>JSON.parse(x)))];
const first=await handles();const learn=first.filter(h=>/learn|lesson/i.test(h));console.log('Learn handles on the first page:',learn.join(' ; '));
await p.screenshot({path:out+'/learn-1start.png'});
const target=process.env.HANDLE??learn.find(h=>/lessons|learn/i.test(h));if(!target){console.log('FAIL no Learn button');process.exit(1)}
let at;for(let i=0;i<40&&!at;i++){at=(await req('ui.at',{handle:target})).ok;if(!at){await p.mouse.move(650+i%7,640);await p.waitForTimeout(100)}}
if(!at){console.log('FAIL not on screen:',target);process.exit(1)}
await p.mouse.move(at[0],at[1]);await p.waitForTimeout(150);const t0=Date.now();await p.mouse.click(at[0],at[1]);
let asked=false,opened=0,last=[];
while(Date.now()-t0<20000){await p.waitForTimeout(200);await p.mouse.move(900+(Date.now()%5),600);last=await handles();
 if(!asked&&last.some(h=>/^dialog:(ok|cancel)$|sc_plugin_install|plugin_install/.test(h))){asked=true;await p.screenshot({path:out+'/learn-2asked.png'})}
 if(last.some(h=>/^dialog:button::/.test(h))||last.some(h=>/panel.*learn/i.test(h))){opened=Date.now()-t0;break}
 if(asked)break}
await p.waitForTimeout(2500);await p.screenshot({path:out+'/learn-3open.png'});
console.log('clicked',target,'| asked',asked,'| course open after',opened?opened+' ms':'never','| page errors',errs.length);
console.log('new handles:',(await handles()).filter(h=>!first.includes(h)).filter(h=>/dialog|learn|panel|plugin/i.test(h)).slice(0,14).join(' ; '));
console.log('camera:',JSON.stringify(await req('engine.execute',{command:'view.camera',params:{}})).slice(0,300));
await b.close();const good=opened&&!asked;console.log(good?'OK':'FAIL');process.exit(good?0:1);
