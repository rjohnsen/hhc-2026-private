'use strict';

const lifecycle=require('./objective-lifecycle.cjs');
const {defaultRegistry}=require('./challenge-adapters.cjs');
const {CtfObjectiveProvider}=require('./ctf-objectives.cjs');
const {registry:objectiveRegistry}=require('./challenge-registry.cjs');

function summaryFor(objective){return objectiveRegistry.find(entry=>entry.objectiveId===objective.id)?.title||objective.title||objective.id;}

async function importCompleted(root,objective,{adapterId='ctf-badge-import'}={}){
 let record=await lifecycle.load(root,objective.id);
 if(record.state==='verified_complete')return record;
 const steps={
  unknown:['discovered',{source:'ctf-badge'}],
  discovered:['understood',{objectiveSummary:summaryFor(objective)}],
  understood:['challenge_located',{surface:'ctf-badge-objective'}],
  challenge_located:['solving',{adapterId}],
  solving:['technical_success',{technicalVerified:true,method:'CTF badge final completion implies prior technical completion'}],
  technical_success:['completion_check',{completionObserved:true,method:'ctf-badge-objective-class'}],
  completion_check:['verified_complete',{objectiveVerified:true,method:'ctf-badge-objective-class'}]
 };
 while(record.state!=='verified_complete'){
  const next=steps[record.state];if(!next)throw Error(`Cannot import completed objective from ${record.state}`);
  record=lifecycle.transition(record,next[0],{evidence:next[1],note:'Imported from authoritative CTF badge completion'});await lifecycle.save(root,record);
 }
 return record;
}

async function synchronizeCompleted(root,snapshot,adapterRegistry=defaultRegistry()){
 const imported=[];
 for(const objective of snapshot.objectives||[]){
  if(!objective.completed)continue;
  const adapter=adapterRegistry.forObjective(objective.id);
  const record=await importCompleted(root,objective,{adapterId:adapter?.id||'ctf-badge-import'});
  imported.push({objectiveId:objective.id,state:record.state,adapterId:adapter?.id||null});
 }
 return imported;
}

function classify(snapshot,adapterRegistry=defaultRegistry()){
 return (snapshot.objectives||[]).map(objective=>{
  const adapter=adapterRegistry.forObjective(objective.id);
  return {...objective,adapterId:adapter?.id||null,nextAction:objective.completed?'none':adapter?'solve':'research'};
 });
}

function chooseNext(snapshot,adapterRegistry=defaultRegistry()){
 const objectives=classify(snapshot,adapterRegistry).filter(item=>item.available!==false&&!item.completed);
 return objectives.find(item=>item.adapterId)||objectives[0]||null;
}

async function status(page,root,{provider=new CtfObjectiveProvider(page),adapterRegistry=defaultRegistry(),synchronize=true}={}){
 const snapshot=await provider.inspect();if(snapshot.mode!=='ctf')return {status:'not-ctf',objectives:[]};
 const imported=synchronize?await synchronizeCompleted(root,snapshot,adapterRegistry):[];
 const objectives=classify(snapshot,adapterRegistry),next=chooseNext(snapshot,adapterRegistry);
 return {status:'ok',mode:'ctf',completed:objectives.filter(x=>x.completed).length,total:objectives.length,imported,next,objectives,selected:snapshot.selected};
}

async function runOne(page,root,objectiveId,{provider=new CtfObjectiveProvider(page),adapterRegistry=defaultRegistry(),recordEvent=async()=>{}}={}){
 const snapshot=await provider.inspect();if(snapshot.mode!=='ctf')return {status:'not-ctf',objectiveId};
 const objective=(snapshot.objectives||[]).find(item=>item.id===objectiveId);if(!objective)return {status:'objective-missing',objectiveId};
 if(objective.completed){const record=await importCompleted(root,objective,{adapterId:adapterRegistry.forObjective(objectiveId)?.id||'ctf-badge-import'});return {status:'already-complete',objectiveId,state:record.state};}
 const adapter=adapterRegistry.forObjective(objectiveId);if(!adapter)return {status:'research-required',objectiveId,title:objective.title,reason:'No challenge adapter is registered'};
 return require('./objective-orchestrator.cjs').runObjective(root,objectiveId,{registry:adapterRegistry,source:'ctf-badge',objectiveSummary:summaryFor(objective),context:{game:page,root,ctfProvider:provider},recordEvent});
}

async function resume(page,root,options={}){
 const provider=options.provider||new CtfObjectiveProvider(page),adapterRegistry=options.adapterRegistry||defaultRegistry();
 const snapshot=await provider.inspect();if(snapshot.mode!=='ctf')return {status:'not-ctf'};
 await synchronizeCompleted(root,snapshot,adapterRegistry);
 const next=chooseNext(snapshot,adapterRegistry);if(!next)return {status:'all-visible-objectives-complete'};
 if(!next.adapterId)return {status:'research-required',objectiveId:next.id,title:next.title,reason:'No challenge adapter is registered'};
 return runOne(page,root,next.id,{...options,provider,adapterRegistry});
}

module.exports={summaryFor,importCompleted,synchronizeCompleted,classify,chooseNext,status,runOne,resume};

