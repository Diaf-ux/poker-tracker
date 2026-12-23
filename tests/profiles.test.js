const assert=require('node:assert/strict');
const R=require('../trainer-preview/river.js');
const {profiles,streetInfo,response,leadChance,bbLikelihood}=R.test;
const phone=profiles.Телефон,reg=profiles.Регуляр;
const weak=streetInfo([44,25,11],[24,3]); // 8c 2s on Kc 8d 4s
for(const prev of [undefined,'check','call','lead','raise']){
  const a=response(weak,phone,false,prev),b=response(weak,reg,false,prev);
  assert.ok(a.call>b.call && a.raise<b.raise && a.fold<b.fold);
  if(prev===undefined||prev==='check') console.log(prev??'flop',a,b);
}
for(const board of [[44,25,11],[44,25,11,40]]){
  for(let a=0;a<51;a++)for(let b=a+1;b<52;b++){
    if(board.includes(a)||board.includes(b))continue;
    const hand=streetInfo(board,[a,b]);
    for(const style of Object.values(profiles)){
      for(const prev of board.length===3?[undefined]:['check','call','lead','raise']){
        const lead=leadChance(hand,style,prev);
        assert.ok(lead>=0&&lead<=1);
        for(const full of [true,false]){
          const {call,raise,fold}=response(hand,style,full,prev);
          assert.ok(Math.abs(call+raise+fold-1)<1e-12);
          assert.ok(Math.min(call,raise,fold)>=0);
          assert.equal(bbLikelihood(hand,'call',style,full,prev),(1-lead)*call);
          assert.equal(bbLikelihood(hand,'raise',style,full,prev),(1-lead)*raise);
        }
      }
    }
  }
}
let seed=712;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const profile of Object.keys(R.notes)){
  for(let i=0;i<5;i++){
    const s=R.generate(rand,undefined,profile);
    assert.equal(s.profile,profile);
    assert.ok(R.sensitivity(s).stable);
    assert.equal(s.range.length,990);
  }
}
assert.throws(()=>R.generate(rand,undefined,'unknown'));
const base={board:[36,8,45,11,37],hero:[25,50],flop:0,turn:0,bet:6};
function bluffEffect(profile){
 const x={...base,profile};
 return R.leadProbability(x)-R.leadProbability({...x,bluffScale:0});
}
assert.ok(bluffEffect('Телефон')<bluffEffect('Регуляр'));
console.log('Profiles OK');
