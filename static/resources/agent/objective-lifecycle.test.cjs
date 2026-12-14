'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const lifecycle=require('./objective-lifecycle.cjs');

test('objective lifecycle follows the complete verified sequence',()=>{
 let record=lifecycle.create('objExample',{at:'2026-01-01T00:00:00.000Z'});
 const steps=[
  ['discovered',{source:'npc'}],
  ['understood',{objectiveSummary:'Solve the bounded example'}],
  ['challenge_located',{surface:'https://example.2026.holidayhackchallenge.com/'}],
  ['solving',{adapterId:'example'}],
  ['technical_success',{technicalVerified:true,evidenceRef:'runs/example/result.json'}],
  ['npc_return',{npcContacted:true,npcId:'example-npc'}],
  ['verified_complete',{objectiveVerified:true,markerObserved:true}]
 ];
 for(const [state,evidence] of steps)record=lifecycle.transition(record,state,{evidence});
 assert.equal(record.state,'verified_complete');
 assert.equal(record.revision,7);
 assert.equal(record.history.length,7);
});

test('cannot skip technical or NPC verification',()=>{
 let record=lifecycle.create('objExample');
 assert.throws(()=>lifecycle.transition(record,'technical_success',{evidence:{technicalVerified:true}}),/Invalid objective transition/);
 for(const [state,evidence] of [['discovered',{source:'npc'}],['understood',{objectiveSummary:'x'}],['challenge_located',{surface:'x'}],['solving',{adapterId:'x'}]])record=lifecycle.transition(record,state,{evidence});
 assert.throws(()=>lifecycle.transition(record,'technical_success',{evidence:{technicalVerified:false}}),/verified evidence/);
 record=lifecycle.transition(record,'technical_success',{evidence:{technicalVerified:true}});
 assert.throws(()=>lifecycle.transition(record,'npc_return',{evidence:{npcContacted:false}}),/confirmed contact/);
});

test('sensitive evidence fields are rejected',()=>{
 const record=lifecycle.create('objExample');
 assert.throws(()=>lifecycle.transition(record,'discovered',{evidence:{source:'npc',progressToken:'secret'}}),/Sensitive evidence/);
});

test('records persist atomically and reload',async()=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'hhc-objective-'));
 let record=await lifecycle.load(root,'objExample');
 record=lifecycle.transition(record,'discovered',{evidence:{source:'fixture'}});
 await lifecycle.save(root,record);
 assert.deepEqual(await lifecycle.load(root,'objExample'),record);
 const entries=await fs.readdir(path.join(root,'world','objectives'));
 assert.deepEqual(entries,['objExample.json']);
});

