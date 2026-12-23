const assert=require('node:assert/strict'),T=require('../trainer-preview/tasks'),R=require('../trainer-preview/river');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
let seed=519;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const [i,profile] of Object.keys(R.notes).entries()){
 const t=T.create('flop-bet',{profile,random}),s=t.solution;
 assert.equal(t.street,'flop');
 assert.equal(s.hands.length,1081);
 assert.equal(s.turns.length,47);
 near(s.turns.reduce((sum,r)=>sum+r.probability,0),1);
 near(s.turns.reduce((sum,r)=>sum+r.probability*r.ev,0),s.ev);
 near(s.turns.reduce((sum,r)=>sum+r.probability*r.equity,0),s.equity);
 near(s.hands.reduce((sum,h)=>sum+h.weight*h.equity,0),s.equity);
 assert.equal(T.grade(t,s.best).good,s.stable?true:null);
 assert.ok(s.turns.every(r=>r.ev>=-t.spot.bet-1e-8&&r.ev<=t.spot.pot+t.spot.stack+1e-8));
 if(!i){
   assert.deepEqual(T.replay(JSON.parse(t.id)),t);
   const {hero,board}=t.spec;
   const live=Array.from({length:52},(_,i)=>i).filter(c=>![...hero,...board].includes(c));
   let n=0;
   for(const a of live)for(const b of live)if(a<b){
     const score=R.rank([...board,...hero,a,b]);
     for(const h of s.hands)if(!h.cards.includes(a)&&!h.cards.includes(b)){
       const v=R.rank([...board,...h.cards,a,b]);
       h.sum=(h.sum||0)+(1+Math.sign(score-v))/2;n++;
     }
   }
   assert.equal(n,1081*990);
   for(const h of s.hands)near(h.sum/990,h.equity);
   assert.throws(()=>T.replay({...t.spec,bet:0}));
   const nuts=T.replay({...t.spec,board:[32,36,40],hero:[44,48]});
   near(nuts.solution.equity,1);
   assert.ok(nuts.solution.ev>=nuts.spot.pot+nuts.spot.bet-1e-8);
 }
 console.log(profile,s.best,s.ev);
}
