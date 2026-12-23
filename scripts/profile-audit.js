// python scripts/cash-audit.py PATH --boards | node scripts/profile-audit.js
const R=require('../trainer-preview/river'),A=require('node:assert/strict');
const profiles=Object.keys(R.notes), pct=x=>+(100*x).toFixed(2);
const boards=require('node:fs').readFileSync(0,'utf8').trim().split('\n').filter(Boolean).map(s=>s.split(' ').map(Number));
const totals=profiles.map(()=>[0,0,0,0]);
for(const board of boards)profiles.forEach((profile,i)=>{
 const r=R.publicForecast({position:'BTN',open:3,depth:100,profile,board,flop:0,turn:0});
 A.ok(r.lead<=1&&r.lead>=0);
 totals[i][0]+=r.lead;
 for(const b of r.bySize)totals[i][b.size<=.5?1:b.size<1?2:3]+=b.probability;
});
if(boards.length)profiles.forEach((p,i)=>{
 const [sum,...sizes]=totals[i];
 console.log(boards.length,p,pct(sum/boards.length),sizes.map(x=>pct(x/sum)));
});
const input={position:'HU',open:2.5,depth:50,threeBet:false,hero:[31,32],board:[21,29,12,18,17],flop:0,turn:0,flopMove:'check',turnMove:'check',bet:5,profile:'Телефон'};
const {bbWeight,bbLikelihood,streetInfo,preflop}=R.test;
const p=preflop(input);
for(const profile of profiles){
 const style=R.test.profiles[profile],x={...input,profile};
 const spot=R.build(x),sol=R.solve(spot);
 const weights=[0,0,0,0],shares=[0,0,0,0];
 for(const {cards,outcome} of sol.hands){
   const w=bbWeight(p,profile,...cards);
   const f=w*bbLikelihood(streetInfo(x.board.slice(0,3),cards),'check',style,false);
   const t=f*bbLikelihood(streetInfo(x.board.slice(0,4),cards),'check',style,false,'check',false);
   [1,w,f,t].forEach((v,i)=>{weights[i]+=v;shares[i]+=v*(1+outcome)/2});
 }
 const byBet=[1.67,2.5,3.33,5,7.5].map(bet=>pct(R.solve(R.build({...x,bet})).equity));
 console.log(profile,shares.map((v,i)=>pct(v/weights[i])),byBet);
 if(profile==='Телефон'){
   A.equal(pct(sol.equity),11.22);A.equal(sol.hands.length,990);
   console.log('stress',R.sensitivity(x).cases.map(c=>[c.policy,pct(c.equity)]));
   console.log('bluffScale',[0,1,2,4,6,8,10].map(bluffScale=>pct(R.solve(R.build({...x,bluffScale})).equity)));
 }
}
for(const profile of profiles){
 const t=R.turnBet({...input,profile,board:input.board.slice(0,4),bet:2.5});
 const r=t.solution.rivers.find(x=>x.card===input.board[4]);
 const x=R.build({...input,profile,turn:2.5,turnMove:'lead',bet:10});
 const q=R.solve(x);
 console.log('same line',profile,r.bets.find(b=>b.amount===10).action,q.best,pct(q.equity));
}
// Fixed HU line, both sizes fit. Test every river, ignoring hero raises in both modes.
let seed=2212;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const differences=profiles.map(()=>[0,0,0]);
for(let i=0;i<10;i++){
 const pool=Array.from({length:52},(_,j)=>j);
 const take=()=>pool.splice(Math.floor(random()*pool.length),1)[0];
 const hero=[take(),take()],board=[take(),take(),take(),take()];
 const turns=profiles.map(profile=>R.turnBet({...input,profile,hero,board,bet:2.5}).solution);
 for(const card of pool)profiles.forEach((profile,j)=>{
   const plan=turns[j].rivers.find(x=>x.card===card);
   for(const b of plan.bets.filter(b=>[5,10].includes(b.amount))){
     const x=R.build({...input,profile,hero,board:[...board,card],turn:2.5,turnMove:'lead',bet:b.amount});
     const q=R.solve(x),d=differences[j];
     d[0]++;
     if(q.best!==b.action)d[b.action==='call'?1:2]++;
   }
 });
}
console.log('comparisons / turn predicts call only / river calls only',differences);
A.ok(differences.every(([n,a,b])=>n===920&&a===0&&b===0));
for(const profile of profiles){
 let flips=0,raises=0;
 for(let i=0;i<20;i++){
   const x=R.generate(random,undefined,profile),s=R.solve(x),style=R.test.profiles[profile].turn,base=style.callOdds;
   const best=factor=>{
     try{
       style.callOdds=base*factor;
       const r=R.raisePlan(x,s);
       return r&&r.ev>Math.max(0,s.ev)?'raise':s.best;
     }finally{style.callOdds=base}
   };
   if(best(1)==='raise')raises++;
   if(best(.5)!==best(2))flips++;
 }
 console.log('20 tasks / raises / changed under stress',profile,raises,flips);
}
