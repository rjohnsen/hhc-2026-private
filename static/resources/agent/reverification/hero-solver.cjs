'use strict';

const {ChallengeSessionManager}=require('./challenge-session.cjs');

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function inspectRuntime(frame){
 return frame.evaluate(()=>{
  const game=window.game;if(!game?.scene?.getScene)return {available:false};
  const scene=game.scene.getScene('GameScene'),state=typeof gameState==='undefined'?null:gameState;
  const active=!!scene?.sys?.isActive?.();
  return {available:true,gameScenePresent:!!scene,active,playing:state?.isPlaying===true||active&&scene?.noteIndex>0,noteCount:Array.isArray(scene?.notes)?scene.notes.length:null,hitCount:Array.isArray(scene?.notes)?scene.notes.filter(note=>note?.getData?.('hit')===true).length:null,hasLaneHandler:typeof scene?.onKeyPress==='function',phase:active?'game-scene-active':'menu'};
 });
}

async function findRuntime(manager,{timeoutMs=12000}={}){
 const end=Date.now()+timeoutMs;
 while(Date.now()<end){
  const matches=[];
  for(const entry of manager.frames({challengeOnly:true}))try{const runtime=await inspectRuntime(entry.frame);if(runtime.available&&runtime.gameScenePresent)matches.push({...entry,runtime});}catch{}
  if(matches.length===1)return matches[0];if(matches.length>1)throw Error('Ambiguous Holiday Hack Hero runtimes');await sleep(150);
 }
 return null;
}

async function installAutoplayer(frame,{windowMs=100}={}){
 if(!Number.isInteger(windowMs)||windowMs<5||windowMs>120)throw Error('Autoplayer window must be 5..120 ms');
 return frame.evaluate(({windowMs})=>{
  if(!window.game?.scene?.getScene)return {installed:false,reason:'phaser-runtime-missing'};
  window.__hhcHeroAgent?.stop?.();
  const bot={running:true,fired:0,frames:0,error:null,windowMs,frame:null,stop(){this.running=false;if(this.frame!==null)cancelAnimationFrame(this.frame);}};
  window.__hhcHeroAgent=bot;
  function tick(){
   if(!bot.running)return;bot.frames++;
   try{
    const scene=window.game?.scene?.getScene('GameScene'),state=typeof gameState==='undefined'?null:gameState;
    if(scene?.sys?.isActive?.()&&state?.isPlaying&&Array.isArray(scene.notes)&&typeof scene.onKeyPress==='function'){
     const elapsed=scene.time.now-state.startTime;
     const due=scene.notes.filter(note=>note?.active&&!note.getData('hit')).map(note=>({note,lane:note.getData('l'),delta:note.getData('t')-scene.audioOffset-elapsed})).filter(item=>Number.isInteger(item.lane)&&Number.isFinite(item.delta)&&Math.abs(item.delta)<=bot.windowMs).sort((a,b)=>Math.abs(a.delta)-Math.abs(b.delta));
     for(const item of due){if(!item.note.active||item.note.getData('hit'))continue;scene.onKeyPress(item.lane);if(item.note.getData('hit'))bot.fired++;}
    }
   }catch(error){bot.error=String(error?.message||error).slice(0,160);bot.stop();return;}
   bot.frame=requestAnimationFrame(tick);
  }
  bot.frame=requestAnimationFrame(tick);return {installed:true,windowMs};
 },{windowMs});
}

async function snapshotAutoplayer(frame){return frame.evaluate(()=>{const bot=window.__hhcHeroAgent,game=window.game,scene=game?.scene?.getScene?.('GameScene'),state=typeof gameState==='undefined'?null:gameState;return {installed:!!bot,running:bot?.running===true,fired:bot?.fired??0,frames:bot?.frames??0,error:bot?.error??null,playing:state?.isPlaying===true,noteCount:Array.isArray(scene?.notes)?scene.notes.length:null,hitCount:Array.isArray(scene?.notes)?scene.notes.filter(note=>note?.getData?.('hit')===true).length:null};});}

async function snapshotResult(frame){return frame.evaluate(()=>{
 const scene=window.game?.scene?.getScene?.('ResultsScene'),state=typeof gameState==='undefined'?null:gameState;
 if(!scene?.sys?.isActive?.()||!state)return {active:false};
 const texts=(scene.children?.list||[]).filter(item=>item?.type==='Text'&&item.visible).map(item=>String(item.text||'').slice(0,120));
 const hits=Object.fromEntries(['perfect','great','good','miss'].map(key=>[key,Number(state.hits?.[key]||0)]));
 const total=Object.values(hits).reduce((sum,count)=>sum+count,0),successful=hits.perfect+hits.great+hits.good;
 const resultText=texts.filter(value=>/CHALLENGE COMPLETE|SONG CLEARED|not high enough|error|invalid/i.test(value)).slice(0,5);
 return {active:true,currentSong:String(state.currentSong||''),score:Number(state.score||0),hits,accuracy:total?Math.round(successful/total*1000)/10:0,decided:resultText.length>0,accepted:texts.includes('CHALLENGE COMPLETE!'),resultText};
 });}

async function exactExpertControl(frame){
 const candidates=await frame.locator('button,[role="button"],a').evaluateAll(elements=>elements.map((element,index)=>({index,label:String(element.textContent||element.getAttribute('aria-label')||'').replace(/\s+/g,' ').trim(),visible:!!element.getClientRects().length,disabled:element.matches(':disabled,[aria-disabled="true"]')})).filter(item=>item.visible&&!item.disabled&&/^(?:Winter Oveland - But Harder|Expert)$/i.test(item.label)));
 return candidates.length===1?candidates[0]:null;
}

async function activateExactPhaserControl(frame,label){
 return frame.evaluate(({label})=>{
  const scenes=window.game?.scene?.getScenes?.().filter(scene=>scene.sys?.isActive?.())||[];
  const labels=scenes.flatMap(scene=>(scene.children?.list||[]).filter(object=>object?.visible&&object.type==='Text'&&String(object.text||'').trim()===label));
  if(labels.length!==1)return {activated:false,reason:'label-count',count:labels.length,label};
  const text=labels[0],point={x:text.x,y:text.y};
  const controls=(text.scene?.children?.list||[]).filter(object=>object?.visible&&object.input&&object.eventNames?.().includes('pointerdown')&&object.getBounds?.().contains(point.x,point.y));
  if(controls.length!==1)return {activated:false,reason:'control-count',count:controls.length,label};
  controls[0].emit('pointerdown');return {activated:true,label,scene:text.scene.sys.settings.key};
 },{label});
}

async function waitFor(frame,predicate,{timeoutMs=5000,intervalMs=50}={}){
 const end=Date.now()+timeoutMs;let value=null;
 while(Date.now()<end){value=await predicate();if(value)return value;await sleep(intervalMs);}
 return null;
}

async function runHero(game,{ctfProvider,record=async()=>{},timeoutMs=12000,windowMs=100,completionTimeoutMs=240000}={}){
 if(!ctfProvider)return {status:'ctf-provider-required'};
 await game.bringToFront?.();
 const manager=await new ChallengeSessionManager(game,{objectiveId:'objHero',record}).start();
 try{
  let found=await findRuntime(manager,{timeoutMs:750});
  if(!found){const opened=await ctfProvider.openTerminal('objHero');if(opened.status!=='terminal-clicked'&&opened.status!=='selected')return {status:'needs-challenge-open',activation:opened};found=await findRuntime(manager,{timeoutMs});}
  if(!found)return {status:'runtime-missing',diagnostic:await manager.inspect({limit:20})};
  const installed=await installAutoplayer(found.frame,{windowMs});if(!installed.installed)return {status:'autoplayer-not-installed',reason:installed.reason};
  const completionResponses=[];
  const onResponse=async response=>{try{if(new URL(response.url()).pathname!=='/api/session/complete-challenge')return;const data=await response.json();completionResponses.push({httpStatus:response.status(),success:data?.success===true,challengeCompleted:data?.challenge_completed===true});}catch{}};
  found.frame.page().on('response',onResponse);
  try{
  let control=await exactExpertControl(found.frame).catch(()=>null),method=null;
  if(control){await found.frame.locator('button,[role="button"],a').nth(control.index).click();method='exact-visible-control';}
  else{
   const retry=await activateExactPhaserControl(found.frame,'Retry');
   if(retry.activated){control={label:retry.label};method='exact-phaser-control';}
   else{
    const start=await waitFor(found.frame,async()=>{const state=await activateExactPhaserControl(found.frame,'START');return state.activated?state:null;},{timeoutMs:7000});
    if(start)await waitFor(found.frame,async()=>found.frame.evaluate(()=>window.game?.scene?.getScene?.('MenuScene')?.sys?.isActive?.()===true),{timeoutMs:7000});
    const expert=await waitFor(found.frame,async()=>{const state=await activateExactPhaserControl(found.frame,'Winter Oveland - But Harder');return state.activated?state:null;},{timeoutMs:7000});
    if(expert){control={label:expert.label};method='exact-phaser-control';}
   }
  }
  if(control){await record('hero_expert_started',{method,label:control.label});await waitFor(found.frame,async()=>(await inspectRuntime(found.frame)).active,{timeoutMs:5000});}
  const runtime=await inspectRuntime(found.frame),autoplayer=await snapshotAutoplayer(found.frame);
  if(!control||!runtime.active)return {status:'needs-expert-start',runtime,autoplayer,location:found.location,expertControl:control?.label||null,method};
  const completed=await waitFor(found.frame,async()=>{const result=await snapshotResult(found.frame);return result.active&&result.decided?result:null;},{timeoutMs:completionTimeoutMs,intervalMs:500});
  const finalAutoplayer=await snapshotAutoplayer(found.frame).catch(()=>autoplayer);
  const serverAccepted=completionResponses.some(response=>response.httpStatus===200&&response.success&&response.challengeCompleted);
  const freshTechnicalResult=completed?.accepted===true&&completed.currentSong==='winter_oveland_hard'&&completed.accuracy>=95&&finalAutoplayer.fired>0&&serverAccepted;
  return freshTechnicalResult?{status:'technical-complete',verification:completed,completionResponses,autoplayer:finalAutoplayer,location:found.location,expertControl:control.label,method}:{status:'technical-unverified',verification:completed||await snapshotResult(found.frame).catch(()=>null),completionResponses,autoplayer:finalAutoplayer,location:found.location,expertControl:control.label,method};
  }finally{found.frame.page().off('response',onResponse);}
 }finally{await manager.stop();}
}

module.exports={inspectRuntime,findRuntime,installAutoplayer,snapshotAutoplayer,snapshotResult,exactExpertControl,activateExactPhaserControl,runHero};
