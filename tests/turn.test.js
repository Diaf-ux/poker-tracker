const assert=require('node:assert/strict'),R=require('../trainer-preview/river.js');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10);
const x={hero:[50,46],board:[34,22,0,43],flop:10.5,flopMove:'call',depth:50,threeBet:true,profile:'Регуляр'};
const s=R.turnAllIn(x),r=s.solution;
assert.equal(s.pot,42);assert.equal(s.bet,29);near(r.threshold,.29);
assert.equal(r.hands.length,1035);
assert.equal(r.rivers.length,46);
near(r.rivers.reduce((v,c)=>v+c.probability,0),1);
near(r.rivers.reduce((v,c)=>v+c.probability*c.equity,0),r.equity);
let ev=0,n=0;
for(const h of r.hands){
 let score=0;
 for(let c=0;c<52;c++){
   if([...x.hero,...x.board,...h.cards].includes(c))continue;
   const a=R.solve({hero:x.hero,board:[...x.board,c],range:[{...h,weight:1}],pot:s.pot,bet:s.bet});
   ev+=h.weight*a.ev/44;score+=a.equity;n++;
 }
 near(score/44,h.equity);
}
assert.equal(n,45540);near(ev,r.ev);
near(r.win+r.tie/2,r.equity);
assert.throws(()=>R.turnAllIn({...x,board:[50,22,0,43]}));
assert.throws(()=>R.turnAllIn({...x,board:[...x.board,4]}));
let seed=67;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const profile of Object.keys(R.notes)){
 const results=new Set();
 for(let i=0;i<30;i++){
   const h=R.generateTurn(random,profile);
   assert.equal(h.profile,profile);assert.equal(h.board.length,4);
   assert.ok(h.solution.stable && h.stack===h.bet && h.bet>0);
   near(h.pot+2*h.bet,2*h.depth+h.dead);
   results.add(h.solution.best);
 }
 assert.equal(results.size,2);
}
console.log('Turn OK',n,ev);
