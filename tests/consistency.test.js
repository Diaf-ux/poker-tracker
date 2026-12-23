const assert=require('node:assert/strict'),R=require('../trainer-preview/river'),T=require('../trainer-preview/tasks');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
const base={profile:'Телефон',position:'HU',depth:50,open:2.5,threeBet:false,hero:[31,32],board:[21,29,12,18,17],
  flop:0,turn:0,flopMove:'check',turnMove:'check',bet:5,version:1,model:'postflop-12',mode:'river'};
const control=T.replay(base);
near(control.solution.equity,.11221281275931416);
assert.ok(control.solution.stable&&control.solution.checks.every(c=>c.winners.join()==='fold'));
const bluff=T.replay({...base,profile:'Маньяк',position:'HJ',depth:200,open:3,hero:[9,11],board:[29,45,7,23,6],bet:2.17});
assert.ok(!bluff.solution.stable);
for(const a of bluff.actions)assert.equal(T.grade(bluff,a).good,null);
const flop=R.flopBet({...base,bet:2.5,board:base.board.slice(0,3)});
const plan=flop.solution.turns.find(t=>t.card===18);
for(const b of plan.bets){
 const turn=R.turnBet({...base,flop:2.5,flopMove:'lead',bet:b.amount,board:base.board.slice(0,4)});
 assert.equal(turn.solution.best,b.action);
 const rr=turn.solution.rivers.find(x=>x.card===17);
 for(const bet of rr.bets){
   const river=R.build({...base,flop:2.5,flopMove:'lead',turn:b.amount,turnMove:'lead',bet:bet.amount});
   assert.equal(R.solve(river).best,bet.action);
 }
 const rp=R.raisePlan(turn,turn.solution,1,true);
 for(const [i,scale] of [.5,2].entries())near(rp.stress[i],R.raisePlan(turn,turn.solution,scale).ev);
}
console.log('Cross-street replay and grading OK');
