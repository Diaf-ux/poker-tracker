const assert=require('node:assert/strict'),R=require('../trainer-preview/river');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
const common={profile:'Регуляр',depth:100,open:3,flop:0,turn:0,flopMove:'check',turnMove:'check',hero:[31,32],board:[21,29,12,18,17],bet:6};
const river=R.build(common),turn=R.turnBet({...common,board:common.board.slice(0,4)});
const flop=R.flopBet({...common,board:common.board.slice(0,3)});
for(const spot of [river,turn,flop]){
 const result=spot.solution??R.solve(spot);
 const plan=R.raisePlan(spot,result,1,true);
 assert.ok(plan.reraise.probability>0&&plan.fold>0&&plan.call>0);
 for(const [i,x] of [.5,2].entries()){
   near(plan.stress[i],R.raisePlan(spot,result,x).ev);
   near(plan.reStress[i],R.raisePlan(spot,result,1,false,x).ev);
 }
}
const chop=R.build({...common,hero:[31,33],board:[32,36,40,44,48]});
const plan=R.raisePlan(chop,R.solve(chop));
near(plan.fold,0);near(plan.ev,3);near(plan.reraise.equity,.5);
assert.equal(plan.reraise.action,'call');
const short=R.build({...common,depth:50,bet:9});
const response=R.raisePlan(short,R.solve(short));
assert.equal(response.reraise.to,47);
console.log('Re-raise stress, split pot and capped stack OK');
