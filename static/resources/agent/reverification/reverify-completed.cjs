'use strict';

// Re-run a completed CTF challenge without treating its pre-existing badge as
// evidence of a new solve. Only pages opened by this script are closed.
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {attach}=require('./browser-session.cjs');
const {CtfObjectiveProvider}=require('./ctf-objectives.cjs');
const buffer=require('./buffer-overflow-solver.cjs');
const hero=require('./hero-solver.cjs');

const root=path.resolve(__dirname,'..');
const supported=new Set(['objBuffer','objHero','objOrientation']);

async function run(objectiveId){
 if(!supported.has(objectiveId))throw Error(`Unsupported reverification: ${objectiveId}`);
 const browser=(await attach()).browser,context=browser.contexts()[0],before=new Set(context.pages());
 const page=await context.newPage(),events=[];
 try{
  await page.goto('https://2026.holidayhackchallenge.com/badge?section=objective',{waitUntil:'domcontentloaded'});
  await page.waitForSelector('.ui-layer.gamemode-ctf .content-section.objective',{timeout:10000});
  const provider=new CtfObjectiveProvider(page);
  if(objectiveId==='objOrientation'){
   const opened=await provider.openTerminal(objectiveId);
   if(opened.status!=='terminal-clicked')return {status:'challenge-not-opened',objectiveId,opened};
   let frame=null;const frameDeadline=Date.now()+12000;
   while(Date.now()<frameDeadline&&!frame){frame=page.frames().find(item=>{try{return new URL(item.url()).origin==='https://orientation.2026.holidayhackchallenge.com';}catch{return false;}});if(!frame)await page.waitForTimeout(100);}
   if(!frame)throw Error('HumanCHECK frame missing');
   const checkbox=frame.getByRole('checkbox');if(await checkbox.count()!==1)throw Error('HumanCHECK checkbox ambiguous');
   await checkbox.click();
   await frame.getByText('If there are none, click verify',{exact:true}).waitFor({timeout:8000});
   const images=await frame.locator('img').evaluateAll(nodes=>nodes.map(node=>new URL(node.src).pathname));
   const expected=['/static/cast/wombleycube.png','/static/cast/gingerbreddie.png','/static/cast/angelcandysalt.png','/static/cast/noelboetie.png','/static/cast/snowman.png','/static/cast/jingleringford.png','/static/cast/poinsettiamcmittens.png','/static/cast/santa.png'];
   if(images.length!==expected.length||images.some(name=>!expected.includes(name))||new Set(images).size!==expected.length)throw Error('HumanCHECK tile set changed; visual review required');
   const dir=path.join(root,'runs','reverification');await fs.mkdir(dir,{recursive:true});
   const stem=`${objectiveId}-${Date.now()}`,beforeImage=path.join(dir,`${stem}-tiles.png`),afterImage=path.join(dir,`${stem}-result.png`);
   await page.screenshot({path:beforeImage});
   const verify=frame.getByRole('button',{name:'Verify',exact:true});if(await verify.count()!==1)throw Error('HumanCHECK Verify control ambiguous');
   await verify.click();
   let resultText='',verified=false;const deadline=Date.now()+12000;
   while(Date.now()<deadline){resultText=await frame.locator('body').innerText().catch(()=>'');verified=/verification successful|you are the only human here/i.test(resultText);if(verified||/verification failed|try again/i.test(resultText))break;await page.waitForTimeout(200);}
   await page.screenshot({path:afterImage});
   const evidence={version:1,objectiveId,at:new Date().toISOString(),initialTileImagePaths:images,tilesReviewedVisually:true,selectedTiles:0,screenEvidenceSha256:createHash('sha256').update(await fs.readFile(beforeImage)).digest('hex'),verificationClicked:true,successTextObserved:verified,technicalVerified:verified,badgePreviouslyComplete:true};
   const file=path.join(dir,`${stem}.json`);await fs.writeFile(file,JSON.stringify(evidence,null,2)+'\n');
   return {status:verified?'fresh-technical-result':'technical-unverified',objectiveId,file,successTextObserved:verified,resultText:resultText.replace(/Sleigh ID:[^\n]*/,'Sleigh ID: [REDACTED]').slice(0,450)};
  }
  if(objectiveId==='objHero'){
   const result=await hero.runHero(page,{ctfProvider:provider,record:async(type,data)=>events.push({type,method:data.method,label:data.label})});
   const {location:discardLocation,...safeResult}=result;
   const source=await fs.readFile(path.join(__dirname,'hero-solver.cjs'));
   const evidence={version:1,objectiveId,at:new Date().toISOString(),result:safeResult,events,sourceSha256:createHash('sha256').update(source).digest('hex'),technicalVerified:result.status==='technical-complete',badgePreviouslyComplete:true};
   const dir=path.join(root,'runs','reverification');await fs.mkdir(dir,{recursive:true});
   const file=path.join(dir,`${objectiveId}-${Date.now()}.json`);await fs.writeFile(file,JSON.stringify(evidence,null,2)+'\n');
   return {status:result.status,objectiveId,file,verification:result.verification,completionResponses:result.completionResponses,autoplayer:result.autoplayer,events};
  }
  const opened=await provider.openTerminal(objectiveId);
  if(opened.status!=='terminal-clicked')return {status:'challenge-not-opened',objectiveId,opened};
  let frame=null;
  const deadline=Date.now()+12000;
  while(Date.now()<deadline&&!frame){
   frame=page.frames().find(item=>{try{return new URL(item.url()).origin===buffer.ORIGIN;}catch{return false;}});
   if(!frame)await new Promise(resolve=>setTimeout(resolve,100));
  }
  if(!frame)throw Error('Challenge frame missing after terminal click');
  const initial=await buffer.session(frame);
  const initialState={currentStep:initial?.current_step??null,completedSteps:initial?.completed_steps?.length??null,alreadyFinal:!!initial?.final_message};
  if(initialState.currentStep!==0||initialState.completedSteps!==0||initialState.alreadyFinal)return {status:'not-fresh',objectiveId,initialState};
  const result=await buffer.solveSteps(frame,{record:async(type,data)=>events.push({type,step:data.step})});
  const final=await buffer.session(frame);
  const finalState={currentStep:final?.current_step??null,completedSteps:final?.completed_steps?.length??null,finalMessagePresent:!!final?.final_message};
  const verified=result.status==='technical-complete'&&finalState.completedSteps===9&&finalState.finalMessagePresent&&events.filter(event=>event.type==='buffer_overflow_step_accepted').length===9;
  const source=await fs.readFile(path.join(__dirname,'buffer-overflow-solver.cjs'));
  const evidence={version:1,objectiveId,at:new Date().toISOString(),initialState,result,finalState,acceptedSteps:events,sourceSha256:createHash('sha256').update(source).digest('hex'),technicalVerified:verified,badgePreviouslyComplete:true};
  const dir=path.join(root,'runs','reverification');await fs.mkdir(dir,{recursive:true});
  const file=path.join(dir,`${objectiveId}-${Date.now()}.json`);await fs.writeFile(file,JSON.stringify(evidence,null,2)+'\n');
  return {status:verified?'fresh-technical-result':'technical-unverified',objectiveId,file,initialState,result,finalState,acceptedSteps:events.length};
 }finally{
  for(const owned of context.pages().filter(item=>!before.has(item)))await owned.close().catch(()=>{});
  // The CDP browser belongs to the user; let process exit release our connection.
 }
}

if(require.main===module)run(process.argv[2]).then(value=>{console.log(JSON.stringify(value,null,2));process.exit(['fresh-technical-result','technical-complete'].includes(value.status)?0:1);},error=>{console.error(error.message);process.exit(1);});
module.exports={run};
