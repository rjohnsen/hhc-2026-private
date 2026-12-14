'use strict';

const fs=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');

const VERSION=1;
const STATES=Object.freeze([
 'unknown',
 'discovered',
 'understood',
 'challenge_located',
 'solving',
 'technical_success',
 'completion_check',
 'npc_return',
 'verified_complete'
]);
const index=state=>STATES.indexOf(state);
const ALLOWED=Object.freeze({
 unknown:['discovered'],discovered:['understood'],understood:['challenge_located'],
 challenge_located:['solving'],solving:['technical_success'],
 technical_success:['completion_check','npc_return'],
 completion_check:['verified_complete'],npc_return:['verified_complete'],verified_complete:[]
});

function validObjectiveId(value){
 return typeof value==='string'&&/^obj[A-Za-z0-9_-]+$/.test(value);
}

function create(objectiveId,{at=new Date().toISOString()}={}){
 if(!validObjectiveId(objectiveId))throw Error('Invalid objective ID');
 return {version:VERSION,objectiveId,state:'unknown',revision:0,updatedAt:at,history:[]};
}

function validate(record){
 if(!record||record.version!==VERSION||!validObjectiveId(record.objectiveId)||index(record.state)<0||!Number.isInteger(record.revision)||record.revision<0||!Array.isArray(record.history))throw Error('Invalid objective lifecycle record');
 return record;
}

function sanitizedEvidence(value){
 if(value===null||value===undefined)return null;
 if(typeof value!=='object'||Array.isArray(value))throw Error('Evidence must be an object');
 const forbidden=/token|cookie|authorization|credential|secret|password/i;
 const out={};
 for(const [key,item] of Object.entries(value)){
  if(forbidden.test(key))throw Error(`Sensitive evidence field rejected: ${key}`);
  if(['string','number','boolean'].includes(typeof item)||item===null)out[key]=typeof item==='string'?item.slice(0,500):item;
  else if(Array.isArray(item)&&item.every(x=>['string','number','boolean'].includes(typeof x)))out[key]=item.slice(0,50).map(x=>typeof x==='string'?x.slice(0,200):x);
 }
 return out;
}

function requiredEvidence(next,evidence){
 const has=key=>Object.hasOwn(evidence||{},key)&&evidence[key]!==null&&evidence[key]!=='';
 const equals=(key,value)=>Object.hasOwn(evidence||{},key)&&evidence[key]===value;
 if(next==='discovered'&&!has('source'))throw Error('Discovery requires source evidence');
 if(next==='understood'&&!has('objectiveSummary'))throw Error('Understanding requires an objective summary');
 if(next==='challenge_located'&&!has('surface'))throw Error('Challenge location requires a surface');
 if(next==='solving'&&!has('adapterId'))throw Error('Solving requires an adapter ID');
 if(next==='technical_success'&&!equals('technicalVerified',true))throw Error('Technical success requires verified evidence');
 if(next==='completion_check'&&!equals('completionObserved',true))throw Error('Completion check requires observed completion evidence');
 if(next==='npc_return'&&!equals('npcContacted',true))throw Error('NPC return requires confirmed contact');
 if(next==='verified_complete'&&!equals('objectiveVerified',true))throw Error('Completion requires objective verification');
}

function transition(current,next,{evidence={},at=new Date().toISOString(),note=null}={}){
 validate(current);
 const from=index(current.state),to=index(next);
 if(to<0)throw Error('Unknown objective state');
 if(!ALLOWED[current.state]?.includes(next))throw Error(`Invalid objective transition: ${current.state} -> ${next}`);
 const clean=sanitizedEvidence(evidence)||{};
 requiredEvidence(next,clean);
 const event={from:current.state,to:next,at,evidence:clean};
 if(typeof note==='string'&&note.trim())event.note=note.trim().slice(0,500);
 return {...current,state:next,revision:current.revision+1,updatedAt:at,history:[...current.history,event]};
}

async function atomicWrite(file,value){
 await fs.mkdir(path.dirname(file),{recursive:true});
 const temporary=`${file}.${randomUUID()}.tmp`;
 await fs.writeFile(temporary,JSON.stringify(value,null,2));
 await fs.rename(temporary,file);
}

function fileFor(root,objectiveId){
 if(!validObjectiveId(objectiveId))throw Error('Invalid objective ID');
 return path.join(root,'world','objectives',`${objectiveId}.json`);
}

async function load(root,objectiveId){
 const file=fileFor(root,objectiveId);
 try{return validate(JSON.parse(await fs.readFile(file,'utf8')));}
 catch(error){if(error.code==='ENOENT')return create(objectiveId);throw error;}
}

async function save(root,record){
 validate(record);await atomicWrite(fileFor(root,record.objectiveId),record);return record;
}

async function advance(root,objectiveId,next,options={}){
 const current=await load(root,objectiveId);
 return save(root,transition(current,next,options));
}

module.exports={VERSION,STATES,ALLOWED,validObjectiveId,create,validate,sanitizedEvidence,transition,fileFor,load,save,advance};

