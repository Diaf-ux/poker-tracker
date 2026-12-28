// Offline paired comparison. Generate with postflop-16 checkout for the exact
// original sample, or pass the saved specs as JSON, one per line.
const fs=require('node:fs');
const assert=require('node:assert/strict');
const T=require('../trainer-preview/tasks');
const R=require('../trainer-preview/river');
const n=()=>({fold:0,call:0,raise:0,negativeCalls:0,disputed:0,checks:0,bets:0});
function add(s,row){
  row[s.best]++;
  row.disputed+=Number(!s.stable);
  row.negativeCalls+=Number(s.ev<0);
  for(const r of s.rivers){
    row.checks+=r.probability*r.check;
    if(r.afterCheck==='bet')row.bets+=r.probability*r.check;
  }
}
function* sample(){
  if(process.argv[2]){
    for(const line of fs.readFileSync(process.argv[2],'utf8').trim().split('\n'))yield JSON.parse(line);
    return;
  }
  // Existing postflop-16 RNG, with the old continuation used for selection.
  // Run the previous checkout in a separate directory, without modifying it.
  const path=require('node:path');
  if(!process.env.PREVIOUS_TRAINER)throw Error('Set PREVIOUS_TRAINER to the previous trainer-preview directory');
  const old=require(path.resolve(process.env.PREVIOUS_TRAINER,'tasks.js'));
  for(let seed of [1,1000,5000]){
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    for(let i=0;i<40;i++)yield old.create('turn-bet',{random,profile:'Осторожный'}).spec;
  }
}
const before=n(),after=n();
for(const spec of sample()){
  assert.equal(spec.model,R.priorRiver);
  const old=T.replay(spec).solution,live=T.replay({...spec,model:R.currentModel}).solution;
  assert(Math.abs(old.equity-live.equity)<1e-9);
  assert(Math.abs(live.rivers.reduce((v,r)=>v+r.ev*r.probability,0)-live.ev)<1e-8);
  add(old,before);add(live,after);
}
for(const row of [before,after])row.betAfterCheck=row.bets/row.checks;
console.table({before,after});
