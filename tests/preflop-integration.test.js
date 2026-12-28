'use strict';
const assert=require('node:assert/strict');
const P=require('../trainer-preview/preflop');
const R=require('../trainer-preview/river');
const {preflop,ipWeight,bbWeight}=R.test;
const hj=preflop({position:'HJ',depth:50,open:3});
assert.equal(ipWeight(hj,18,22),0);
assert.equal(ipWeight(preflop({...hj,depth:100}),18,22),0);
assert(ipWeight(preflop({position:"HJ",open:3,depth:100,model:R.previousModel}),18,22)>0);
assert.equal(ipWeight(preflop({...hj,depth:100}),18,22),0);
assert(ipWeight(preflop({position:"HJ",depth:50,open:3,model:R.legacyModel}),18,22)>0);
for(const profile of P.profiles){
  for(const [threeBet,fourBet] of [[false,false],[true,false],[true,true]]){
    const p=preflop({position:'CO',depth:100,open:3,limpers:2,threeBet,fourBet,profile});
    const line=['limp','limp','isolate','fold','fold',threeBet?'threeBet':'call','fold','fold'];
    if(threeBet)line.push(...(fourBet?['fourBet','call']:['call']));
    const state=line.reduce(P.step,P.start({players:{UTG:'Любитель',HJ:'Любитель',BB:profile}}));
    assert.equal(p.base,2.5+2*(fourBet?45:threeBet?20:5));
    for(const seat of ['CO','BB']){
      const rows=new Map(P.range(state,seat).map(h=>[h.cards.join(),h.weight]));
      for(let a=0;a<52;a++)for(let b=a+1;b<52;b++){
        const w=seat==='CO'?ipWeight(p,b,a):bbWeight(p,profile,b,a);
        assert.equal(w,rows.get([a,b].join())??0);
      }
    }
    if(threeBet)assert.equal(bbWeight(p,profile,0,4),0);
  }
}
console.log('Preflop integration OK');
