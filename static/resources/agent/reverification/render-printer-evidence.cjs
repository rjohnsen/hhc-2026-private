'use strict';

const fs=require('node:fs/promises');
const {attach}=require('./browser-session.cjs');
const {parseGcode}=require('./printer-forensics.cjs');

async function render(gcodeFile,outputFile,{layer=4.95}={}){
 const segments=parseGcode(await fs.readFile(gcodeFile,'utf8')).filter(item=>Math.abs(item.z-layer)<0.001);
 if(segments.length<100)throw Error('Expected a substantial extrusion layer');
 const browser=(await attach()).browser,context=browser.contexts()[0],page=await context.newPage();
 try{
  await page.setContent('<canvas width="1800" height="500" aria-label="Rendered printer extrusion layer"></canvas>');
  await page.locator('canvas').evaluate((canvas,lines)=>{
   const ctx=canvas.getContext('2d'),xs=lines.flatMap(s=>[s.x1,s.x2]),ys=lines.flatMap(s=>[s.y1,s.y2]);
   const minX=Math.min(...xs),maxX=Math.max(...xs),minY=Math.min(...ys),maxY=Math.max(...ys);
   const scale=Math.min(1700/(maxX-minX),400/(maxY-minY)),offsetX=(canvas.width-(maxX-minX)*scale)/2,offsetY=(canvas.height-(maxY-minY)*scale)/2;
   ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='#171717';ctx.lineWidth=1.35;ctx.lineCap='round';
   for(const s of lines){ctx.beginPath();ctx.moveTo(offsetX+(s.x1-minX)*scale,canvas.height-offsetY-(s.y1-minY)*scale);ctx.lineTo(offsetX+(s.x2-minX)*scale,canvas.height-offsetY-(s.y2-minY)*scale);ctx.stroke();}
  },segments);
  await page.locator('canvas').screenshot({path:outputFile});
  return {outputFile,layer,segments:segments.length};
 }finally{await page.close();}
}

if(require.main===module)render(process.argv[2],process.argv[3]).then(value=>{console.log(JSON.stringify(value));process.exit();},error=>{console.error(error.message);process.exit(1);});
module.exports={render};
