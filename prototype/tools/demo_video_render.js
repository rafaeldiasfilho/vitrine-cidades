"use strict";
/* Renders the demo product video frame by frame from tools/demo_video_scene.html (fictional, emoji only).
   Run from prototype/: node tools/demo_video_render.js  (needs Playwright), then:
   ffmpeg -framerate 24 -i tools/frames/%04d.png -c:v libx264 -pix_fmt yuv420p -crf 30 -preset slow -movflags +faststart assets/demo/sushi-hana-combinado.mp4
   ffmpeg -i tools/frames/0185.png -q:v 4 assets/demo/sushi-hana-combinado.jpg   (then delete tools/frames/) */
const { chromium } = require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:540,height:540}});
await p.goto('file://'+__dirname+'/demo_video_scene.html');await p.waitForTimeout(300);
require('fs').mkdirSync(__dirname+'/frames',{recursive:true});const fps=24,dur=8000;let n=0;
for(let t=0;t<=dur;t+=1000/fps){await p.evaluate(t=>setT(t),t);await p.screenshot({path:__dirname+`/frames/${String(n++).padStart(4,'0')}.png`});}
await b.close();console.log(n);})();
