'use strict';

const REQUIRED=Object.freeze(['discover','execute','verifyTechnicalCompletion','verifyObjectiveCompletion']);

function validateAdapter(adapter){
 if(!adapter||typeof adapter.id!=='string'||!/^[a-z][a-z0-9-]*$/.test(adapter.id))throw Error('Challenge adapter requires a stable ID');
 if(!Array.isArray(adapter.objectiveIds)||!adapter.objectiveIds.length||!adapter.objectiveIds.every(x=>typeof x==='string'&&/^obj/.test(x)))throw Error(`Adapter ${adapter.id} requires objective IDs`);
 for(const method of REQUIRED)if(typeof adapter[method]!=='function')throw Error(`Adapter ${adapter.id} is missing ${method}()`);
 return adapter;
}

class ChallengeAdapterRegistry{
 constructor(adapters=[]){this.adapters=new Map();for(const adapter of adapters)this.register(adapter);}
 register(value){const adapter=validateAdapter(value);if(this.adapters.has(adapter.id))throw Error(`Duplicate challenge adapter: ${adapter.id}`);for(const existing of this.adapters.values())for(const objectiveId of adapter.objectiveIds)if(existing.objectiveIds.includes(objectiveId))throw Error(`Objective ${objectiveId} already handled by ${existing.id}`);this.adapters.set(adapter.id,adapter);return adapter;}
 byId(id){return this.adapters.get(id)||null;}
 forObjective(objectiveId){return [...this.adapters.values()].find(adapter=>adapter.objectiveIds.includes(objectiveId))||null;}
 list(){return [...this.adapters.values()].map(({id,objectiveIds,capabilities={}})=>({id,objectiveIds:[...objectiveIds],capabilities:{...capabilities}}));}
}

function whetstoneAdapter(){
 return validateAdapter({
  id:'whetstone',
  objectiveIds:['objWhetstone'],
  capabilities:{browser:true,npcFollowup:true,deterministic:true},
  async discover(context){
   if(context.ctfProvider){
    const selected=await context.ctfProvider.select('objWhetstone');
    return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objWhetstone'}`,selected}:selected;
   }
   const orchestrator=require('./challenge-orchestrator.cjs');
   const manager=context.manager;
   if(!manager)throw Error('Whetstone discovery requires a challenge session manager');
   return orchestrator.discoverChallengeSurface(manager);
  },
  async execute(context){
   if(context.ctfProvider){const opened=await context.ctfProvider.openTerminal('objWhetstone');if(opened.status!=='terminal-clicked'&&opened.status!=='selected')return {status:'needs-challenge-open',activation:opened};}
   return require('./challenge-orchestrator.cjs').run(context.game,context.root,context.options||{});
  },
  async verifyTechnicalCompletion(result){
   const won=result?.serverResult?.won===true||result?.status==='challenge-win-observed';
   return {verified:won,method:'Whetstone FINAL challengeResult',evidenceRef:result?.runDir||null};
  },
  async verifyObjectiveCompletion(result,context={}){
   if(context.ctfProvider){const badge=await context.ctfProvider.verifyComplete('objWhetstone');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}
   let status=result;
   if(!status&&context.root){
    try{status=JSON.parse(await require('node:fs/promises').readFile(require('node:path').join(context.root,'world','challenge-status','objWhetstone.json'),'utf8'));}catch(error){if(error.code!=='ENOENT')throw error;}
   }
   const followup=status?.followup;
   return {npcContacted:followup?.status==='npc-contacted',objectiveVerified:followup?.objectiveToken===true,method:'Bubble Lightington follow-up and gameplay marker'};
  }
 });
}

function portalAdapter(){
 return validateAdapter({
  id:'holiday-portal',
  objectiveIds:['objPortal'],
  capabilities:{browser:true,protocol:true,npcFollowup:false,deterministic:true,separateLeaderboardVerification:true},
  async discover(context){
   if(context.ctfProvider){const selected=await context.ctfProvider.select('objPortal');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objPortal'}`,selected}:selected;}
   return context.scout?.('objPortal')??{status:'scout-required'};
  },
  async execute(){return {status:'specialist-required',reason:'Portal toolchain is not yet wrapped for unattended campaign execution'};},
  async verifyTechnicalCompletion(result){
   const serverAccepted=result?.serverAccepted===true||result?.response?.accepted===true;
   const progressAdvanced=result?.progressAdvanced===true||Number.isInteger(result?.issuedHighest);
   const leaderboardRegistered=result?.leaderboardRegistered===true;
   return {verified:serverAccepted&&progressAdvanced,serverAccepted,progressAdvanced,leaderboardRegistered};
  },
  async verifyObjectiveCompletion(result,context={}){
   if(context.ctfProvider){const badge=await context.ctfProvider.verifyComplete('objPortal');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}
   return {npcContacted:result?.npcContacted===true,objectiveVerified:result?.objectiveVerified===true,method:'Portal NPC follow-up not yet integrated'};
  }
 });
}

function heroAdapter(){
 return validateAdapter({
  id:'holiday-hack-hero',objectiveIds:['objHero'],capabilities:{browser:true,deterministic:true,phaser:true,ctf:true},
  async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objHero');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objHero'}`,selected}:selected;},
  async execute(context){return require('./hero-solver.cjs').runHero(context.game,{ctfProvider:context.ctfProvider,record:context.options?.record||(async()=>{})});},
  async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.verification?.accepted===true&&result?.verification?.accuracy>=95&&result?.completionResponses?.some(response=>response.httpStatus===200&&response.success===true&&response.challengeCompleted===true)===true,method:'Fresh Expert performance and server-accepted completion response'};},
  async verifyObjectiveCompletion(result,context={}){if(!context.ctfProvider)return {npcContacted:false,objectiveVerified:false};const badge=await context.ctfProvider.verifyComplete('objHero');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}
 });
}

function sqlInjectionAdapter(){
 return validateAdapter({
  id:'sql-injection',objectiveIds:['objSqlInjection'],capabilities:{browser:true,web:true,deterministic:true,ctf:true},
  async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objSqlInjection');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objSqlInjection'}`,selected}:selected;},
  async execute(context){return require('./sql-injection-solver.cjs').solveSqlInjection(context.game,{ctfProvider:context.ctfProvider,record:context.options?.record||(async()=>{})});},
  async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.evidence?.userCount>=2,method:'Authenticated task API returned records for multiple owners'};},
  async verifyObjectiveCompletion(result,context={}){if(!context.ctfProvider)return {npcContacted:false,objectiveVerified:false};const badge=await context.ctfProvider.verifyComplete('objSqlInjection');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}
 });
}

function reversingIntroductionAdapter(){
 return validateAdapter({
  id:'reversing-introduction',objectiveIds:['objReverse'],capabilities:{browser:true,reverseEngineering:true,deterministic:true,ctf:true},
  async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objReverse');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objReverse'}`,selected}:selected;},
  async execute(context){return require('./reversing-introduction-solver.cjs').solveReversingIntroduction(context.game,{ctfProvider:context.ctfProvider,record:context.options?.record||(async()=>{})});},
  async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.completed===9,method:'Learning platform accepted all nine guided answers'};},
  async verifyObjectiveCompletion(result,context={}){if(!context.ctfProvider)return {npcContacted:false,objectiveVerified:false};const badge=await context.ctfProvider.verifyComplete('objReverse');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}
 });
}

function bufferOverflowAdapter(){
 return validateAdapter({
  id:'buffer-overflow',objectiveIds:['objBuffer'],capabilities:{browser:true,binaryExploitation:true,deterministic:true,ctf:true,sandboxed:true},
  async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objBuffer');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objBuffer'}`,selected}:selected;},
  async execute(context){return require('./buffer-overflow-solver.cjs').solveBufferOverflow(context.game,{ctfProvider:context.ctfProvider,record:context.options?.record||(async()=>{})});},
  async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.completed===9,method:'Buffer Overflow platform accepted nine steps and shell workflow'};},
  async verifyObjectiveCompletion(result,context={}){if(!context.ctfProvider)return {npcContacted:false,objectiveVerified:false};const badge=await context.ctfProvider.verifyComplete('objBuffer');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}
 });
}
function sortingAdapter(){return validateAdapter({id:'shared-responsibility-sorting',objectiveIds:['objSorting'],capabilities:{browser:true,api:true,deterministic:true,ctf:true},async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objSorting');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objSorting'}`,selected}:selected;},async execute(context){return require('./sorting-solver.cjs').solveSorting(context.game,{ctfProvider:context.ctfProvider,record:context.options?.record||(async()=>{})});},async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.won===true,method:'Cloud Trail summary reported victory'};},async verifyObjectiveCompletion(result,context={}){if(!context.ctfProvider)return {npcContacted:false,objectiveVerified:false};const badge=await context.ctfProvider.verifyComplete('objSorting');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}});}
function jigsawAdapter(){return validateAdapter({id:'jigsaw-pyramid',objectiveIds:['objJigsaw'],capabilities:{browser:true,api:true,cryptography:true,deterministic:true,ctf:true},async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objJigsaw');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objJigsaw'}`,selected}:selected;},async execute(context){return require('./jigsaw-solver.cjs').solveJigsaw(context.game,{ctfProvider:context.ctfProvider,record:context.options?.record||(async()=>{})});},async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.serverAccepted===true&&result?.level===9,method:'Jigsaw server accepted signed level-nine result'};},async verifyObjectiveCompletion(result,context={}){if(!context.ctfProvider)return {npcContacted:false,objectiveVerified:false};const badge=await context.ctfProvider.verifyComplete('objJigsaw');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}});}
function dtmfAdapter(){return validateAdapter({id:'dtmf',objectiveIds:['objDTMF'],capabilities:{browser:true,audioForensics:true,deterministic:true,ctf:true,solutionOrigin:'independent-live-analysis'},async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objDTMF');return selected.status==='selected'?{status:'found',surface:'published-challenge-audio',selected}:selected;},async execute(context){return require('./dtmf-solver.cjs').solveDtmf(context.game,{ctfProvider:context.ctfProvider});},async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&/^\d{8}$/.test(result?.analysis?.sequence)&&result?.analysis?.events?.length===8,method:'Agent measured eight DTMF frequency pairs from the challenge WAV'};},async verifyObjectiveCompletion(result,context={}){const badge=await context.ctfProvider.verifyComplete('objDTMF');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}});}
function raceConditionAdapter(){return validateAdapter({id:'race-condition',objectiveIds:['objRace'],capabilities:{browser:true,toctou:true,deterministic:true,ctf:true,solutionOrigin:'independent-live-analysis'},async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objRace');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objRace'}`,selected}:selected;},async execute(context){return require('./race-condition-solver.cjs').solveRaceCondition(context.game,{ctfProvider:context.ctfProvider,record:context.options?.record||(async()=>{})});},async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.hash?.verified===true&&typeof result?.recovery?.plaintext==='string',method:'Agent discovered the metadata trust boundary and recovered plaintext through a live TOCTOU race'};},async verifyObjectiveCompletion(result,context={}){const badge=await context.ctfProvider.verifyComplete('objRace');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}});}
function sarifAdapter(){return validateAdapter({id:'sarif-remediation',objectiveIds:['objSarif'],capabilities:{browser:true,staticAnalysis:true,sourceRemediation:true,deterministic:true,ctf:true},async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objSarif');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objSarif'}`,selected}:selected;},async execute(context){return require('./sarif-solver.cjs').solveSarif(context.game,{ctfProvider:context.ctfProvider,record:context.options?.record||(async()=>{})});},async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.success===true&&result?.passed?.length===3,method:'ClausCode review API accepted all three SARIF remediations'};},async verifyObjectiveCompletion(result,context={}){if(!context.ctfProvider)return {npcContacted:false,objectiveVerified:false};const badge=await context.ctfProvider.verifyComplete('objSarif');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}});}
function coldTrailAdapter(){return validateAdapter({id:'cold-trail',objectiveIds:['objMicrosoft'],capabilities:{browser:true,incidentResponse:true,deterministic:true,ctf:true,solutionOrigin:'reference-answer-disabled'},async discover(){return {status:'independent-analysis-required'};},async execute(){return {status:'independent-analysis-required'};},async verifyTechnicalCompletion(){return {verified:false,method:'Badge answer alone is not incident-investigation evidence'};},async verifyObjectiveCompletion(){return {npcContacted:false,objectiveVerified:false};}});}
function printerAdapter(){return validateAdapter({id:'homeforge-printer',objectiveIds:['objPrinter'],capabilities:{browser:true,hardwareForensics:true,multiFactorAuth:true,ctf:true,solutionOrigin:'agent-visual-assisted'},async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objPrinter');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objPrinter'}`,selected}:selected;},async execute(){return {status:'visual-orchestration-required',reason:'Video credentials and rendered G-code must be read from live evidence; hardcoded replay is disabled'};},async verifyTechnicalCompletion(result){return {verified:result?.status==='technical-complete'&&result?.forensics?.pcapParsed===true&&result?.forensics?.hidDerived===true&&result?.forensics?.gcodeRendered===true&&result?.stages?.login===true&&result?.stages?.mfa===true&&result?.stages?.shutdown===true,method:'Live API/video/USB/G-code investigation with server-verified authentication and shutdown'};},async verifyObjectiveCompletion(result,context={}){const badge=await context.ctfProvider.verifyComplete('objPrinter');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}});}
function holidayHackZAdapter(){return validateAdapter({id:'holiday-hack-z',objectiveIds:['objHHZ'],capabilities:{browser:true,gameHacking:true,protocol:true,cryptography:true,ctf:true,solutionOrigin:'independent-live-analysis'},async discover(context){if(!context.ctfProvider)return {status:'ctf-provider-required'};const selected=await context.ctfProvider.select('objHHZ');return selected.status==='selected'?{status:'found',surface:`ctf-badge:${selected.selected?.terminal?.id||'objHHZ'}`,selected}:selected;},async execute(){return {status:'live-owned-checkpoint-required',reason:'The solver must obtain fresh run/battle identities and a server-issued Challenge ownership token; replaying an old save is deliberately unsupported'};},async verifyTechnicalCompletion(result){const evidence=require('./hhz-solver.cjs').verifyChallengeVictory(result?.response||result);return {...evidence,method:'Server accepted an owned, re-signed combat-only checkpoint and verified hacked Jack victory'};},async verifyObjectiveCompletion(result,context={}){const badge=await context.ctfProvider.verifyComplete('objHHZ');return {verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:badge.verified===true,method:badge.method};}});}

function defaultRegistry(){return new ChallengeAdapterRegistry([whetstoneAdapter(),portalAdapter(),heroAdapter(),sqlInjectionAdapter(),reversingIntroductionAdapter(),bufferOverflowAdapter(),sortingAdapter(),jigsawAdapter(),dtmfAdapter(),raceConditionAdapter(),sarifAdapter(),coldTrailAdapter(),printerAdapter(),holidayHackZAdapter()]);}

module.exports={REQUIRED,validateAdapter,ChallengeAdapterRegistry,whetstoneAdapter,portalAdapter,heroAdapter,sqlInjectionAdapter,reversingIntroductionAdapter,bufferOverflowAdapter,sortingAdapter,jigsawAdapter,dtmfAdapter,raceConditionAdapter,sarifAdapter,coldTrailAdapter,printerAdapter,holidayHackZAdapter,defaultRegistry};
