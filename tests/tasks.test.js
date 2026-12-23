const assert=require('node:assert/strict');
const R=require('../trainer-preview/river.js'),T=require('../trainer-preview/tasks.js');
let seed=519;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let keys;
for(const profile of Object.keys(R.notes))for(const mode of ['turn-all-in','turn-bet','river']){
  const t=T.create(mode,{random,profile}),s=t.solution;
  keys??=Object.keys(s);
  assert.deepEqual(Object.keys(s),keys);
  const copy=T.replay(JSON.parse(JSON.stringify(t.spec)));
  assert.deepEqual(copy,t);
  assert.equal(t.spot.profile,profile);
  assert.ok(JSON.stringify(t.spec).length<500);
  assert.ok(Math.abs(s.win+s.tie/2-s.equity)<1e-10);
  assert.ok(Math.abs(s.win+s.tie+s.loss-1)<1e-10);
  assert.equal(s.hands.length,mode==='river'?990:1035);
  assert.equal(s.rivers.length,mode==='river'?0:46);
  const direct=mode==='turn-bet'?R.turnBet(t.spec).solution:mode==='river'?R.solve(R.build(t.spec)):R.turnAllIn(t.spec).solution;
  assert.equal(s.ev,direct.ev);
  const max=Math.max(...Object.values(s.evByAction));
  assert.equal(s.evByAction[s.best],max);
  assert.equal(t.actions.includes('raise'),t.spot.bet<t.spot.stack);
  for(const a of t.actions){
    const result=T.grade(t,a);
    assert.equal(result.good,s.stable?s.evByAction[a]===max:null);
    assert.equal(result.lossBB,s.stable?max-s.evByAction[a]:0);
  }
  assert.throws(()=>T.grade(t,'check'));
  assert.throws(()=>T.replay({...t.spec,model:'other'}));
}
assert.throws(()=>T.create('unknown'));
console.log('15 tasks OK');
