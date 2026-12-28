const assert=require('node:assert/strict'),R=require('../trainer-preview/river.js');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
const style=R.test.profiles.Регуляр;
// A split of private hands with identical betting frequencies. The caller
// cannot fold just the losing half. At 20% only the rounded 3.33 bet is below break-even.
for(const stack of [0,4,50]){
 const b=R.test.riverBranches(10,stack,style,1);
 b.add(.2,.8,1,0);b.add(.8,.8,0,0);
 const v=b.finish(1);
 if(stack===0){near(v.value,2);near(v.check,1);assert.equal(v.bets.length,0);}
 if(stack===50)assert.ok(v.bets.every(x=>x.action===(x.amount<10/3?"call":"fold")));
 if(stack===4)assert.equal(v.bets.length,1);
}
let seed=121;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
let flips=0,positive=0,negative=0;
for(const profile of Object.keys(R.notes)){
 const results=new Set();
 // Preserve the original sample. Use an independent stream for rare
 // branches so additional draws never change the next profile's sample.
 let extraSeed=1;
 const extra=()=>((extraSeed=(Math.imul(extraSeed,1664525)+1013904223)>>>0)/4294967296);
 for(let i=0;i<20||(i<160&&results.size<2);i++){
  const h=R.generateTurnBet(i<80?random:extra,profile),s=h.solution;
  assert.ok(h.stack>h.bet && [1/3,.5,2/3,1].some(x=>Math.round(x*h.pot*100)/100===h.bet));
  assert.equal(s.hands.length,1035);
  assert.equal(s.rivers.length,46);
  assert.ok(s.stable);
  results.add(s.best);
  near(s.rivers.reduce((v,r)=>v+r.probability,0),1);
  near(s.rivers.reduce((v,r)=>v+r.probability*r.ev,0),s.ev);
  near(s.hands.reduce((v,r)=>v+r.weight*r.equity,0),s.equity);
  near(s.win+s.tie/2,s.equity);
  for(const r of s.rivers){
    near(r.check+r.bets.reduce((v,b)=>v+b.probability,0),1);
    assert.ok(r.bets.every(b=>b.amount<=h.stack-h.bet));
    assert.ok(r.ev>=-h.bet-1e-8&&r.ev<=h.pot+h.stack+1e-8);
  }
  const base=s.equity*(h.pot+2*h.bet)-h.bet;
  if(base*s.ev<0)flips++;
  if(base<s.ev)positive++;else negative++;
 }
 assert.equal(results.size,2);
}
assert.ok(positive&&negative);
console.log({flips,positive,negative});
