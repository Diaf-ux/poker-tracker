'use strict';
const assert=require('node:assert/strict');
const P=require('../trainer-preview/preflop');
const L=require('../trainer-preview/preflop-lesson');
const R=require('../trainer-preview/river');
const {preflop,ipWeight}=R.test;
const cards=[16,48];
function rate(players,folds=0){
  let s=P.start({players,open:2.5});
  for(let i=0;i<folds;i++)s=P.step(s,'fold');
  return P.weights(s,...cards).open;
}
assert.equal(rate({}),.65);
assert.equal(rate({BB:'Агрессивный'}),.53);
assert.equal(rate({BB:'Маньяк'}),.45);
assert.equal(rate({BB:'Осторожный'}),.77);
assert.equal(rate({UTG:'Маньяк'},1),rate({},1));
assert(rate({BTN:'Маньяк'},1)<rate({},1));
assert.equal(rate({HJ:'Маньяк',BTN:'Маньяк',BB:'Маньяк'}),.35);
const matrix=BB=>P.matrix(P.start({open:2.5,players:{BB}}));
assert(matrix('Телефон').KQo.open>matrix('Регуляр').KQo.open);
assert(matrix('Телефон').A6s.open<matrix('Регуляр').A6s.open);
for(const BB of P.profiles){
  const m=matrix(BB);
  for(const name of ['AA','KK','AKs'])assert.equal(m[name].open,1);
  assert.equal(m['72o'].open,0);
  const t=L.create(0,BB,()=>0);
  assert.equal(t.state.players.BB,BB);
  for(const pos of t.state.queue.slice(1))assert(P.profiles.includes(t.state.players[pos]));
}
const spec={position:'HJ',depth:100,open:2.5,profile:'Агрессивный'};
const p=preflop(spec),q=preflop({...spec,behind:{BTN:'Маньяк'}});
assert(ipWeight(q,...cards)<ipWeight(p,...cards));
assert.equal(preflop(spec),p);
assert.throws(()=>preflop({...spec,behind:{UTG:'Телефон'}}));
assert.throws(()=>preflop({...spec,behind:{BB:'Маньяк'}}));
assert.throws(()=>preflop({...spec,behind:{SB:'unknown'}}));
const old=preflop({...spec,model:R.staticModel});
assert.equal(ipWeight(old,...cards),ipWeight(preflop({...spec,profile:'Регуляр'}),...cards));
const st=P.step(P.start({players:{BB:spec.profile,...q.behind},open:2.5}),'fold');
const line=['open','fold','fold','fold','call'].reduce(P.step,st);
for(const {cards:[a,b],weight} of P.range(line,'HJ'))assert.equal(ipWeight(q,a,b),weight);
console.log('Opening profiles OK');
