'use strict';

// Publish only bounded observations. Raw browser sessions, credentials, capture
// contents and progress tokens stay in the ignored local runs directory.
const fs=require('node:fs/promises');
const path=require('node:path');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const read=async relative=>{const bytes=await fs.readFile(path.join(root,relative));return {data:JSON.parse(bytes),sha256:sha(bytes),source:relative.replaceAll('\\','/')};};

async function build(){
 const orientation=await read('runs/reverification/objOrientation-1797234640531.json');
 const buffer=await read('runs/reverification/objBuffer-1797233751300.json');
 const hero=await read('runs/reverification/objHero-1797234470217.json');
 const printer=await read('runs/reverification/objPrinter-1797234947971.json');
 const whetstone=await read('runs/challenge-whetstone/2026-12-06T13-14-07-562Z-3049409e/result.json');
 const whetstoneSummary=await read('runs/challenge-whetstone/2026-12-06T13-14-07-562Z-3049409e/summary.json');
 const whetstoneManifest=await read('runs/challenge-whetstone/2026-12-06T13-14-07-562Z-3049409e/manifest.json');
 const portal=await read('runs/portal-auto-run/2026-12-12T09-16-22-372Z/controller.json');
 const requireEvidence=(condition,label)=>{if(!condition)throw Error(`Evidence check failed: ${label}`);};
 requireEvidence(orientation.data.technicalVerified&&orientation.data.successTextObserved&&orientation.data.selectedTiles===0,'Orientation');
 requireEvidence(buffer.data.technicalVerified&&buffer.data.initialState.completedSteps===0&&buffer.data.finalState.completedSteps===9&&buffer.data.acceptedSteps.length===9,'Buffer Overflow');
 requireEvidence(hero.data.technicalVerified&&hero.data.result.verification.accepted&&hero.data.result.verification.accuracy>=95&&hero.data.result.completionResponses.some(x=>x.httpStatus===200&&x.success&&x.challengeCompleted),'Holiday Hack Hero');
 requireEvidence(printer.data.technicalVerified&&printer.data.serverChecks.shutdown.httpStatus===200&&printer.data.serverChecks.shutdown.halted,'3D Printer');
 requireEvidence(whetstone.data.result.won&&whetstone.data.result.humanCorrect===12&&whetstoneManifest.data.source.includes('existing user-supplied writeup'),'CLI Whetstone');
 requireEvidence(portal.data.status==='server-accepted'&&portal.data.response.accepted&&portal.data.response.finalComplete&&portal.data.leaderboard.found,'Holiday Portal');
 const ref=item=>({localSource:item.source,sourceSha256:item.sha256});
 const result={version:1,description:'Separate technical corroboration for six lifecycle records originally imported from a completed CTF badge. This does not establish independent solution discovery or a fully autonomous campaign.',generatedAt:new Date().toISOString(),records:[
  {objectiveId:'objOrientation',evidenceClass:'fresh-visual-and-ui-reverification',at:orientation.data.at,observed:{visualTileReview:true,selectedTiles:0,successTextObserved:true},limit:'The tile judgement used AI-assisted visual review; the badge was already complete.',...ref(orientation)},
  {objectiveId:'objBuffer',evidenceClass:'fresh-agent-execution',at:buffer.data.at,observed:{initialSteps:0,acceptedSteps:9,finalSteps:9,finalMessagePresent:true},limit:'The solver contains challenge-specific programmes and answer constants; this proves execution, not independent discovery.',...ref(buffer)},
  {objectiveId:'objHero',evidenceClass:'fresh-agent-execution',at:hero.data.at,observed:{expertSong:true,noteHits:402,misses:0,accuracyPercent:hero.data.result.verification.accuracy,completionHttpStatus:200,serverAccepted:true},limit:'The agent read the exposed Phaser note schedule and invoked the normal hit handler; it did not play by visual recognition.',...ref(hero)},
  {objectiveId:'objPrinter',evidenceClass:'fresh-ai-assisted-execution',at:printer.data.at,observed:{packets:printer.data.forensics.packetCount,hidReports:printer.data.forensics.hidReports,extrusionSegments:printer.data.forensics.extrusionSegments,firstFactorAccepted:true,secondFactorAccepted:true,shutdownHttpStatus:200,clusterHalted:true},limit:'The video credential and rendered G-code were read with visual assistance. The deterministic campaign adapter still requires that assistance.',...ref(printer)},
  {objectiveId:'objWhetstone',evidenceClass:'archived-agent-run',at:whetstoneSummary.data.ended,observed:{won:true,correct:12,total:12,score:60,highestBotScore:29},limit:'The archived solver used an answer database informed by the existing manual writeup and live feedback.',...ref(whetstone),manifestSha256:whetstoneManifest.sha256},
  {objectiveId:'objPortal',evidenceClass:'archived-protocol-run',at:portal.data.at,observed:{level:portal.data.level,serverAccepted:true,finalComplete:true,progressTokenIssued:true,leaderboardObserved:true},limit:'This one level run demonstrates server acceptance and a visible leaderboard row; it does not by itself prove all levels or the server timing algorithm.',...ref(portal)}
 ]};
 const stage=path.join(root,'.report-reverification'),evidenceDir=path.join(stage,'technical-evidence');await fs.mkdir(evidenceDir,{recursive:true});
 for(const item of [orientation,buffer,hero,printer])await fs.writeFile(path.join(evidenceDir,`${item.data.objectiveId}.json`),JSON.stringify(item.data,null,2)+'\n');
 const boundedWhetstone={objectiveId:'objWhetstone',sourceSha256:whetstone.sha256,manifestSha256:whetstoneManifest.sha256,at:whetstoneSummary.data.ended,result:whetstone.data.result,solverInput:'Existing manual writeup and live question feedback'};
 const boundedPortal={objectiveId:'objPortal',sourceSha256:portal.sha256,at:portal.data.at,level:portal.data.level,status:portal.data.status,server:{accepted:portal.data.response.accepted,finalComplete:portal.data.response.finalComplete,progressTokenIssued:portal.data.response.progressTokenIssued},leaderboard:{found:portal.data.leaderboard.found,reedphishRows:portal.data.leaderboard.playerRows.filter(row=>row.name==='reedphish').map(({rank,time})=>({rank,time}))}};
 await fs.writeFile(path.join(evidenceDir,'objWhetstone.json'),JSON.stringify(boundedWhetstone,null,2)+'\n');
 await fs.writeFile(path.join(evidenceDir,'objPortal.json'),JSON.stringify(boundedPortal,null,2)+'\n');
 for(const record of result.records)record.publishedEvidence=`/resources/technical-evidence/${record.objectiveId}.json`;
 const output=path.join(stage,'agent-technical-reverification.json');await fs.writeFile(output,JSON.stringify(result,null,2)+'\n');
 return {output,records:result.records.length};
}
if(require.main===module)build().then(value=>console.log(JSON.stringify(value)),error=>{console.error(error.message);process.exitCode=1;});
module.exports={build};
