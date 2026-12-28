'use strict';
const assert=require('node:assert/strict');
const R=require('../trainer-preview/river');
const {unbeaten,checkDefense,riverBranches,profiles}=R.test;
const near=(x,y)=>assert(Math.abs(x-y)<1e-8,x+' != '+y);
const row={a:1,b:2,value:2};
assert(unbeaten([row,{a:1,b:3,value:3}],row));
assert(!unbeaten([row,{a:4,b:3,value:3},{a:1,b:3,value:4}],row));
for(const style of Object.values(profiles)){
  for(const price of [.01,.1,.25])for(const q of [0,.15,.25,.5,.8,1]){
    for(const nuts of [true,false])for(const canRaise of [true,false]){
      const d=checkDefense(q,nuts,1,price,canRaise,style,{});
      assert(d.call>=0&&d.raise>=0&&d.call+d.raise<=1+1e-12);
      if(nuts){near(d.call+d.raise,1);near(d.light,0)}
      if(!canRaise)near(d.raise,0);
    }
  }
  assert(checkDefense(1,true,0,.25,true,style,{}).raise>0);
  assert(checkDefense(.05,false,.4,.25,true,style,{}).light>0);
  assert(checkDefense(.2,false,0,.1,true,style,{}).call>=checkDefense(.2,false,0,.25,true,style,{}).call);
}
// Force a check. Aggregate all raises before deciding. A perfect-information
// call against bluffs only would exceed this independently computed result.
for(const fraction of [.02,.4,.9])for(const stack of [0,3,5,7,30]){
  const style=profiles.Регуляр,b=riverBranches(10,stack,style,1);
  const bet=Math.min(5,stack),to=Math.min(15,stack);
  const add=(w,q,share)=>b.add(w,q,share,q?0:1,{rates:[0,0,0,0,0],norm:[1,1,1,1,1,1],vsBet:q,nuts:q===1});
  add(fraction,1,0);add(1-fraction,0,1);
  const plan=b.finish(1);
  if(!stack){near(plan.value,10*(1-fraction));continue}
  const value=to>bet?.85*fraction:0,bluff=to>bet?.06*(1-fraction):0;
  near(plan.defense.raise,value+bluff);
  near(plan.defense.bluff,bluff);
  near(plan.defense.call,fraction-value);
  const ev=10*(1-fraction-bluff)-bet*(fraction-value)+Math.max(-bet*(value+bluff),bluff*(10+to)-value*to);
  near(plan.value,Math.max(10*(1-fraction),ev));
  assert.equal(plan.defense.action,to===bet?null:bluff*(10+to)-value*to>=-bet*(value+bluff)?'call':'fold');
}
const x={position:'HU',depth:50,open:2.5,profile:'Осторожный',hero:[24,28],board:[49,41,0,9],flop:0,flopMove:'check',bet:3.33};
const old=R.turnBet({...x,model:R.priorRiver}).solution,now=R.turnBet(x).solution;
near(old.ev,1.6802258012345366);
near(old.equity,now.equity);
assert(now.ev<0&&now.rivers.some(r=>r.afterCheck==='check'));
for(const r of now.rivers){
  const d=r.defense;
  near(d.fold+d.call+d.raise,1);
  assert(d.bluff>=0&&d.bluff<=d.raise+1e-10);
}
console.log('River defense OK');
