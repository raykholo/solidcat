// cat-tour.mjs <page address> <out folder>: in a fresh profile, with the bolted flange sample open, the cat must follow the pointer over the
// toolbar to the left half, and then, with the pointer at rest, climb a wall, and jump into a hole of the part: first it stands on the part, then it's gone from the view.
// Looks at pictures of the page only: the cat's orange fur in places where nothing else is orange. Exit 1 if a place wasn't reached.
import { chromium } from '@playwright/test';import fs from 'node:fs';
const [,,url,out]=process.argv;fs.mkdirSync(out,{recursive:true});
const LEFT=+(process.env.LEFT??45),REST=+(process.env.REST??240);
const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-webgpu','--use-angle=metal']});
const p=await b.newPage({viewport:{width:1400,height:900},colorScheme:'light'});const eye=await b.newPage();await p.bringToFront();
const errs=[];p.on('pageerror',e=>errs.push(e.message));
await p.goto(url);await p.waitForFunction(()=>typeof window.solidcraft?.request==='function',null,{timeout:90000});await p.waitForTimeout(3000);
await p.mouse.click(1276,560);await p.waitForTimeout(6000);
const req=(m,a={})=>p.evaluate(([m,a])=>window.solidcraft.request(m,a).then(r=>({ok:r}),e=>({error:String(e)})),[m,a]);
await p.mouse.click(1147,755);await p.waitForTimeout(1200);// the helper's "Not now"
// Fur-orange pixels in each box [x0,y0,x1,y1] of a picture.
const fur=async(png,boxes)=>eye.evaluate(async([d,boxes])=>{const i=new Image();i.src='data:image/png;base64,'+d;await i.decode();const c=new OffscreenCanvas(i.width,i.height),g=c.getContext('2d',{willReadFrequently:true});g.drawImage(i,0,0);
 return boxes.map(([x0,y0,x1,y1])=>{const a=g.getImageData(x0,y0,x1-x0,y1-y0).data;let n=0;for(let k=0;k<a.length;k+=4)if(a[k]>200&&a[k+1]>90&&a[k+1]<165&&a[k+2]<90)n++;return n})},[png.toString('base64'),boxes]);
const boxes={left:[20,770,500,845],toolbar:[500,745,900,845],'right wall':[1290,320,1398,700],'left wall':[2,570,90,745],part:[540,340,1130,740],view:[2,320,1398,845]};const names=Object.keys(boxes);
let base;for(let i=0;i<40;i++){base=await fur(await p.screenshot(),Object.values(boxes));if(base[0]+base[3]<1000)break;await p.waitForTimeout(500)}// the loading screen is orange too
console.log('fur before',names.map((n,i)=>n+' '+base[i]).join(', '));
const seen={};let n=0;const t0=Date.now();
const look=async phase=>{const s=await p.screenshot();const f=await fur(s,Object.values(boxes));const t=((Date.now()-t0)/1000).toFixed(1);
 names.forEach((name,i)=>{if(name!=='view'&&f[i]-base[i]>150&&!seen[name]){seen[name]=+t;fs.writeFileSync(`${out}/seen-${name.replace(' ','-')}.png`,s);console.log(`${name} at ${t} s (${f[i]-base[i]} px)`)}});
 const all=f[names.indexOf('view')];// nothing else in the view is orange, and the reference picture has the cat in it
 if(seen.part&&!seen.hole){fs.writeFileSync(`${out}/jump-${String(n).padStart(3,'0')}.png`,s);if(all<40){seen.hole=+t;console.log(`gone into a hole at ${t} s`)}}
 if(n++%4===0)fs.writeFileSync(`${out}/${String(n).padStart(3,'0')}-${phase}.png`,s)};
for(let i=0;i<20;i++){await p.mouse.move(1100-i*48,600+i*11);await p.waitForTimeout(40)}
while(Date.now()-t0<LEFT*1000&&!seen.left){await p.mouse.move(150+12*Math.sin(n),820+5*Math.cos(n));await p.waitForTimeout(350);await look('left')}
await p.waitForTimeout(1500);await look('left');await p.mouse.move(300,640,{steps:10});const r0=Date.now();
const wall=()=>seen['right wall']??seen['left wall'];
while(Date.now()-r0<REST*1000&&!(wall()&&seen.hole)){await p.waitForTimeout(seen.part?60:300);await look('rest')}
const bad=[!seen.left&&'left half',!seen.toolbar&&'toolbar',!wall()&&'a wall',!seen.part&&'the part',!seen.hole&&'a hole'].filter(Boolean);
console.log(bad.length?'FAIL not reached: '+bad.join(', '):'OK',JSON.stringify(seen),'page errors',errs.length,errs[0]??'');await b.close();process.exit(bad.length?1:0);
