'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const {validateAdapter,ChallengeAdapterRegistry,portalAdapter,defaultRegistry}=require('./challenge-adapters.cjs');

function adapter(id,objectiveId){return {id,objectiveIds:[objectiveId],discover:async()=>({}),execute:async()=>({}),verifyTechnicalCompletion:async()=>({verified:false}),verifyObjectiveCompletion:async()=>({npcContacted:false,objectiveVerified:false})};}

test('adapter contract fails closed on missing methods',()=>{
 assert.throws(()=>validateAdapter({id:'bad',objectiveIds:['objBad']}),/missing discover/);
});

test('registry selects one specialist per objective',()=>{
 const registry=new ChallengeAdapterRegistry([adapter('one','objOne')]);
 assert.equal(registry.forObjective('objOne').id,'one');
 assert.equal(registry.forObjective('objMissing'),null);
 assert.throws(()=>registry.register(adapter('two','objOne')),/already handled/);
});

test('default registry exposes Whetstone and Portal capabilities',()=>{
 const list=defaultRegistry().list();
 assert.deepEqual(list.map(x=>x.id),['whetstone','holiday-portal','holiday-hack-hero','sql-injection','reversing-introduction','buffer-overflow','shared-responsibility-sorting','jigsaw-pyramid','dtmf','race-condition','sarif-remediation','cold-trail','homeforge-printer','holiday-hack-z']);
 assert.equal(list.find(x=>x.id==='holiday-portal').capabilities.separateLeaderboardVerification,true);
});

test('Holiday Hack Hero is selected for objHero',()=>{const adapter=defaultRegistry().forObjective('objHero');assert.equal(adapter.id,'holiday-hack-hero');assert.equal(adapter.capabilities.phaser,true);});
test('Holiday Hack Hero cannot be verified from an existing badge alone',async()=>{const verify=defaultRegistry().forObjective('objHero').verifyTechnicalCompletion;assert.equal((await verify({status:'challenge-complete'})).verified,false);assert.equal((await verify({status:'technical-complete',verification:{accepted:true,accuracy:97},completionResponses:[{httpStatus:200,success:true,challengeCompleted:true}]})).verified,true);});
test('SQL Injection is selected for objSqlInjection',()=>{const adapter=defaultRegistry().forObjective('objSqlInjection');assert.equal(adapter.id,'sql-injection');assert.equal(adapter.capabilities.web,true);});
test('Reversing Introduction is selected for objReverse',()=>{const adapter=defaultRegistry().forObjective('objReverse');assert.equal(adapter.id,'reversing-introduction');assert.equal(adapter.capabilities.reverseEngineering,true);});
test('Buffer Overflow is selected for objBuffer',()=>{const adapter=defaultRegistry().forObjective('objBuffer');assert.equal(adapter.id,'buffer-overflow');assert.equal(adapter.capabilities.sandboxed,true);});
test('Sorting is selected for objSorting',()=>{const adapter=defaultRegistry().forObjective('objSorting');assert.equal(adapter.id,'shared-responsibility-sorting');assert.equal(adapter.capabilities.api,true);});
test('Jigsaw is selected for objJigsaw',()=>{const adapter=defaultRegistry().forObjective('objJigsaw');assert.equal(adapter.id,'jigsaw-pyramid');assert.equal(adapter.capabilities.cryptography,true);});
test('DTMF is selected for objDTMF',()=>{const adapter=defaultRegistry().forObjective('objDTMF');assert.equal(adapter.id,'dtmf');assert.equal(adapter.capabilities.audioForensics,true);});
test('Race Condition is selected for objRace',()=>{const adapter=defaultRegistry().forObjective('objRace');assert.equal(adapter.id,'race-condition');assert.equal(adapter.capabilities.toctou,true);});
test('SARIF is selected for objSarif',()=>{const adapter=defaultRegistry().forObjective('objSarif');assert.equal(adapter.id,'sarif-remediation');assert.equal(adapter.capabilities.staticAnalysis,true);});
test('Cold Trail is selected for objMicrosoft',()=>{const adapter=defaultRegistry().forObjective('objMicrosoft');assert.equal(adapter.id,'cold-trail');assert.equal(adapter.capabilities.incidentResponse,true);});
test('3D Printer is selected for objPrinter',()=>{const adapter=defaultRegistry().forObjective('objPrinter');assert.equal(adapter.id,'homeforge-printer');assert.equal(adapter.capabilities.hardwareForensics,true);});
test('Holiday Hack Z is selected for objHHZ',()=>{const adapter=defaultRegistry().forObjective('objHHZ');assert.equal(adapter.id,'holiday-hack-z');assert.equal(adapter.capabilities.cryptography,true);});

test('reference-only answer adapters cannot assert technical completion',async()=>{const adapter=defaultRegistry().forObjective('objMicrosoft');assert.equal((await adapter.execute({})).status,'independent-analysis-required');assert.equal((await adapter.verifyTechnicalCompletion({status:'technical-complete'})).verified,false);});

test('Portal verification preserves three independent outcomes',async()=>{
 const verify=portalAdapter().verifyTechnicalCompletion;
 assert.deepEqual(await verify({response:{accepted:true},issuedHighest:98,leaderboardRegistered:false}),{verified:true,serverAccepted:true,progressAdvanced:true,leaderboardRegistered:false});
 assert.deepEqual(await verify({response:{accepted:true},leaderboardRegistered:true}),{verified:false,serverAccepted:true,progressAdvanced:false,leaderboardRegistered:true});
});

test('Whetstone uses CTF badge provider for final objective verification',async()=>{
 const adapter=defaultRegistry().forObjective('objWhetstone');
 const calls=[];
 const result=await adapter.verifyObjectiveCompletion(null,{ctfProvider:{verifyComplete:async id=>{calls.push(id);return {verified:true,method:'badge'};}}});
 assert.deepEqual(result,{verificationKind:'ctf-badge',npcContacted:false,objectiveVerified:true,method:'badge'});
 assert.deepEqual(calls,['objWhetstone']);
});
