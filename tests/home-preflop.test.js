'use strict';
const assert=require('node:assert/strict');
const P=require('../trainer-preview/preflop');
let seed=7128;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const run=(s,...moves)=>moves.reduce(P.step,s);
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b);
const combos={};
for(let a=0;a<52;a++)for(let b=a+1;b<52;b++){
  const name=P.name(a,b);
  assert.equal(P.name(b,a),name);
  (combos[name]??=[]).push([a,b]);
}
assert.equal(Object.keys(combos).length,169);
for(const [name,rows] of Object.entries(combos))
  assert.equal(rows.length,name.length===2?6:name.endsWith('s')?4:12);
for(const cards of [[0,0],[-1,1],[52,0]])assert.throws(()=>P.name(...cards));
const first=P.start();
assert.throws(()=>P.start({open:4}));
assert.throws(()=>P.start({players:{HJ:'bad'}}));
assert.throws(()=>P.step(first,'call'));
assert.throws(()=>P.step(first,'check'));
const hj=depth=>P.matrix(P.step(P.start({depth}),'fold'));
assert.equal(hj(50).AA.open,1);
for(const h of ['32s','A2o','72o'])assert.equal(hj(50)[h].open,0);
assert.equal(hj(50)['76s'].open,0);assert.equal(hj(100)['76s'].open,0);
assert(hj(100)['76s'].open<hj(200)['76s'].open);
const rfi=(s)=>Object.entries(P.matrix(s)).reduce((n,[k,w])=>n+w.open*combos[k].length,0)/1326;
const opened=[2.5,3,5,10].map(open=>rfi(P.step(P.start({open}),'fold')));
assert(opened.every((n,i)=>!i||opened[i-1]>n));
let s=first,last=0;
for(let i=0;i<4;i++){const f=rfi(s);assert(f>last);last=f;s=P.step(s,'fold')}
const limped=run(first,'limp','limp','limp','limp','limp');
assert.equal(P.context(limped).call,0);
assert.throws(()=>P.step(limped,'fold'));
assert.equal(P.step(limped,'check').history.at(-1).pot,6);
assert.equal(P.context(limped).to,9);
assert.equal(P.step(limped,'isolate').queue.length,5);
const iso=run(first,'limp','limp','fold','isolate');
assert.equal(iso.price,5);assert.deepEqual(iso.queue,['SB','BB','UTG','HJ']);
const squeeze=run(first,'open','call','fold','fold','fold','threeBet');
assert.equal(squeeze.price,15);assert.deepEqual(squeeze.queue,['UTG','HJ']);
const walk=run(first,'fold','fold','fold','fold','fold');
assert.deepEqual(walk.active,['BB']);assert.throws(()=>P.step(walk,'check'));
const hu=P.start({format:'HU'});
assert.deepEqual(hu.paid,[.5,1]);assert.equal(run(hu,'limp','check').history.at(-1).pot,2);
const jam=run(P.start({format:'HU',open:10,depth:50}),'open','threeBet','fourBet');
assert.equal(jam.price,50);
assert.deepEqual(Object.keys(P.matrix(jam).AA),['fold','call']);
assert.throws(()=>P.step(jam,'jam'));
assert.equal(P.step(jam,'call').history.at(-1).pot,100);
const deep=run(hu,'open','threeBet','fourBet','jam','call');
assert.equal(deep.history.at(-1).pot,200);
assert.equal(first.history.length,0);
const before=run(first,'fold'),after=run(before,'open','fold','fold','fold','threeBet');
const end=run(after,'call');
assert.equal(end.history.at(-1).pot,24.5);
const blocked=[1,4,50,51,7];
const rows=P.range(end,'HJ',blocked);
near(rows.reduce((a,b)=>a+b.weight,0),1);
const ratio=rows.map(({cards,weight})=>{
  assert(!cards.some(c=>blocked.includes(c)));
  return P.weights(before,...cards).open*P.weights(after,...cards).call/weight;
});
for(const r of ratio)near(r,ratio[0]);
assert.throws(()=>P.range(first,'HJ',[0,0]));
assert.equal(P.range(first,'BB',[2,3]).length,1225);
const counts={};
let deals=0,matrices=0;
for(const profile of P.profiles)for(const format of ['6max','HU'])for(const depth of [50,100,200])for(const open of [2.5,3,5,10]){
  const players=Object.fromEntries(P.start({format}).seats.map(pos=>[pos,profile]));
  const opt={format,depth,open,players};
  for(let trial=0;trial<100;trial++){
    const {state,cards,pot}=P.deal(opt,rand);deals++;
    assert.equal(new Set(Object.values(cards).flat()).size,state.seats.length*2);
    assert(!state.queue.length&&state.active.length>0);
    assert(state.history.length<40);
    let st=P.start(opt);
    for(const e of state.history){
      counts[e.action]=(counts[e.action]||0)+1;
      const c=P.context(st);
      assert.equal(c.pos,e.pos);
      const row=P.weights(st,...cards[c.pos]);
      assert(row[e.action]>0);
      if(trial<2){
        const m=P.matrix(st);matrices++;
        assert.equal(Object.keys(m).length,169);
        assert.deepEqual(row,m[P.name(...cards[c.pos])]);
        for(const v of Object.values(m)){
          const ps=Object.values(v);
          assert(ps.every(p=>p>=0&&p<=1));near(ps.reduce((x,y)=>x+y),1);
        }
      }
      if(e.action===c.raise)assert(e.to===depth||e.to>=st.price+st.lastRaise-1e-9);
      assert(e.added>=0&&e.to<=depth);near(e.pot,c.pot+e.added);
      st=P.step(st,e.action);
    }
    if(state.active.length>1)for(const pos of state.active)
      near(state.paid[state.seats.indexOf(pos)],state.price);
    near(pot,state.paid.reduce((a,b)=>a+b,0));
  }
}
for(const a of ['check','limp','open','call','threeBet','fourBet','jam','isolate','fold'])assert(counts[a]);
console.log({deals,matrices,counts,opened});
