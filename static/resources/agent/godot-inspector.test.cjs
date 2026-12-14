'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path');
const {safeResourcePath,parseManifest,loaderFacts,recommend,modelPlan}=require('./godot-inspector.cjs');
test('accepts only same-origin resource paths',()=>{
 assert.equal(safeResourcePath('index.js'),'/index.js');
 assert.equal(safeResourcePath('/index.pck.manifest.json'),'/index.pck.manifest.json');
 assert.equal(safeResourcePath('https://evil.example/steal'),null);
 assert.equal(safeResourcePath('/../../etc/passwd'),null);
});
test('manifest summary excludes chunk endpoints and secrets',()=>{
 const result=parseManifest({chunks:[{path:'secret/one',rawBytes:20},{path:'secret/two',rawBytes:30}],sha256:'hash'});
 assert.equal(result.chunkCount,2);assert.equal(result.chunkRawBytes,50);assert.equal(JSON.stringify(result).includes('secret/'),false);
});
test('finds Godot chunk references in loader',()=>{
 const info=loaderFacts('new Engine();loadChunkedPck("index.pck.manifest.json");fetch("index.wasm")');
 assert.equal(info.chunkedPck,true);assert.equal(info.godotEngine,true);
 assert.ok(info.resources.includes('index.wasm'));
});
test('strategy clearly identifies that inspection is not task completion',()=>{
 const plan=recommend({loader:{chunkedPck:true},canvas:[{changed:true}]});
 assert.equal(plan.autonomousSolutionAvailable,false);assert.equal(plan.mode,'passive-observation');
});

test('Ollama successful fetch Response uses boolean ok and returns suggestion',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'hhc-godot-'));
 const original=global.fetch;
 try{
  await fs.writeFile(path.join(dir,'canvas-0-2.png'),Buffer.from('fake-png'));
  global.fetch=async(url,opts)=>{
   assert.equal(url,'http://127.0.0.1:11434/api/chat');
   const request=JSON.parse(opts.body);
   assert.equal(request.model,'qwen3.5:4b');
   assert.ok(request.messages[0].images.length);
   return new Response(JSON.stringify({message:{content:'{"uiState":"menu","experiments":[]}'}}),{status:200,headers:{'content-type':'application/json'}});
  };
  const result=await modelPlan({details:{title:'Holiday Portal',canvases:1,loaderText:''},loader:{},manifest:{},canvas:[{index:0,width:100,height:100,changed:true}]},dir);
  assert.equal(result.status,'suggested');
  assert.match(result.text,/uiState/);
 }finally{global.fetch=original;await fs.rm(dir,{recursive:true,force:true});}
});
test('Ollama non-200 fetch response returns model-error',async()=>{
 const dir=await fs.mkdtemp(path.join(os.tmpdir(),'hhc-godot-'));
 const original=global.fetch;
 try{
  global.fetch=async()=>new Response('unavailable',{status:503});
  const result=await modelPlan({details:{title:'Holiday Portal',canvases:1,loaderText:''},loader:{},manifest:{},canvas:[]},dir);
  assert.deepEqual(result,{status:'model-error',httpStatus:503});
 }finally{global.fetch=original;await fs.rm(dir,{recursive:true,force:true});}
});
