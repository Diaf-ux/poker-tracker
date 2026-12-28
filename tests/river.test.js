// node tests/river.test.js
const R=require('../trainer-preview/river.js'), assert=require('node:assert/strict');
let seed=71;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
// Independent reference: score each five-card subset by multiplicity.
function five(cs){
 const rs=cs.map(c=>2+(c>>2)).sort((a,b)=>b-a);
 const flush=cs.every(c=>c%4===cs[0]%4);
 const unique=[...new Set(rs)];
 const wheel=rs.join()==='14,5,4,3,2';
 const straight=unique.length===5 && (wheel || rs[0]-rs[4]===4);
 const groups=unique.map(r=>[rs.filter(x=>x===r).length,r]).sort((a,b)=>b[0]-a[0]);
 const cat=straight?(flush?8:4):flush?5:({'41':7,'32':6,'311':3,'221':2,'2111':1}[groups.map(g=>g[0]).join('')]||0);
 const ks=straight?[wheel?5:rs[0]]:groups.map(g=>g[1]);
 while(ks.length<5) ks.push(0);
 return ks.reduce((n,k)=>15*n+k,cat);
}
function reference(cs){
 let best=0;
 for(let i=0;i<6;i++) for(let j=i+1;j<7;j++)
   best=Math.max(best,five(cs.filter((_,k)=>k!==i && k!==j)));
 return best;
}
for(let i=0;i<10000;i++){
 const hand=new Set();
 while(hand.size<7) hand.add(Math.floor(rand()*52));
 assert.equal(R.rank([...hand]),reference([...hand]));
}
const royal={board:[32,36,40,44,48],hero:[0,1],range:[{cards:[2,3],weight:1}],pot:12,bet:6};
assert.equal(R.solve(royal).ev,6);
assert.throws(()=>R.solve({...royal,hero:[32,1]}));
const sample={hero:[42,28],board:[33,38,29,40,18],profile:'Маньяк',flop:3,turn:12,bet:12};
const spot=R.build(sample), example=R.solve(spot);
assert.equal(spot.pot,36);
assert.equal(example.threshold,0.2);
const counts={};
for(const h of example.hands){
 const key=R.label(h.value);
 counts[key]=(counts[key]||0)+1;
 assert.equal(h.value,reference([...sample.board,...h.cards]));
}
assert.deepEqual(['A','K','Q'].map(c=>counts['Стрит до '+c]),[16,154,154]);
console.log(counts,example.equity,example.ev);
for(const diff of [{profile:'Регуляр'},{bet:36},{turn:0,bet:12}]){
 const other=R.build({...sample,...diff});
 assert.notDeepEqual(spot.range,other.range);
}
const moves={},results={},times=[];
for(let i=0;i<300;i++){
 const start=performance.now(), s=R.generate(rand,{}), a=R.solve(s);
 times.push(performance.now()-start);
 assert.ok(R.sensitivity(s).stable);
 for(const m of [s.flopMove,s.turnMove]) moves[m]=(moves[m]||0)+1;
 assert.equal(s.stack,100-s.pot/2);
 assert.ok(s.bet<=s.stack && s.bet>0 && s.pot===6+2*(s.flop+s.turn));
 assert.equal(s.range.length,990);
 let sum=0,total=0;
 const hero=reference([...s.board,...s.hero]);
 for(const {cards,weight} of s.range){
   assert.equal(new Set([...s.board,...s.hero,...cards]).size,9);
   const other=i<10?reference([...s.board,...cards]):R.rank([...s.board,...cards]);
   sum+=weight*(hero>other?s.pot+s.bet:hero===other?s.pot/2:-s.bet);
   total+=weight;
 }
 assert.ok(Math.abs(total-1)<1e-10 && Math.abs(a.ev-sum)<1e-9);
 assert.equal(a.best,sum>0?'call':'fold');
 results[a.best]=(results[a.best]||0)+1;
}
assert.ok(results.fold && results.call);
times.sort((a,b)=>a-b);
console.log(moves,results,'ms median/p95',times[150],times[285]);

{
 const input={model:'postflop-13',board:[36,8,45,11,37],hero:[25,50],flop:0,turn:0,bet:6,profile:'Маньяк'};
 const {cases,stable}=R.sensitivity(input);
 assert.equal(stable,false);
 assert.equal(cases[1].ev,R.solve(R.build(input)).ev);
 assert.deepEqual(cases.slice(0,3).map(c=>c.best),['fold','call','call']);
 assert.ok(Math.abs(cases[0].ev+0.63211276)<1e-7);
 const lead=R.leadProbability(input);
 assert.ok(lead>0 && lead<1 && lead>R.leadProbability({...input,bluffScale:0.5}));
 assert.throws(()=>R.sensitivity({...input,bet:undefined}));
 assert.throws(()=>R.build({...input,bluffScale:-1}));
}
{
 const args={model:'postflop-13',board:[36,8,45,11,37],profile:'Регуляр',flop:0,turn:0};
 const forecast=R.publicForecast(args);
 assert.deepEqual(forecast,R.publicForecast({...args,hero:[25,50]}));
 assert.ok(forecast.lead>0 && forecast.lead<1);
 assert.ok(Math.abs(forecast.bySize.reduce((s,x)=>s+x.probability,0)-forecast.lead)<1e-12);
 assert.throws(()=>R.build(args));
}
{
 const args={model:'postflop-13',board:[36,8,45,11,37],profile:'Регуляр',flop:0,turn:0};
 const {lead,bySize}=R.publicForecast(args);
 const large=bySize.filter(x=>x.size>=1).reduce((s,x)=>s+x.probability,0)/lead;
 assert.ok(large>0.06 && large<0.11);
 assert.ok(bySize[2].probability>bySize[1].probability);
 const fallback=R.generate(()=>0);
 assert.ok(R.sensitivity(fallback).stable);
}

{
 const {draw,missedFactor,removal}=R.test;
 const ids=s=>s.split(' ').map(x=>'23456789TJQKA'.indexOf(x[0])*4+'cdhs'.indexOf(x[1]));
 const d=(s,c)=>draw(ids(s),ids(c));
 const none={flush:false,straight:false,multiple:false};
 assert.deepEqual(d('5s 6h 7d 8c','As Qh'),none); // board only
 assert.deepEqual(d('5s 6h 7d 8c','5d 6d'),none); // duplicated ranks
 assert.deepEqual(d('5s 6s 7s 8s','Ah Qh'),none);
 assert.deepEqual(d('5s 6h 7d 2c','8s 9h'),none); // made
 assert.deepEqual(d('As 2h 3d Kc','5s 9h'),{...none,straight:true});
 assert.ok(d('5s 6h 7d Kc','8s 2h').multiple);
 const combo=d('5s 6s 7d Kc','8s 2s');
 assert.ok(combo.flush && combo.multiple);
 assert.ok(missedFactor(combo,0)>missedFactor(none,0));
 for(let made=4;made<=8;made++) assert.equal(missedFactor(combo,made),0);
 // Compare the index with a direct scan of all candidate BTN hands.
 const board=ids('2s 5s 9s Jd Kc');
 for(const [flop,turn] of [[0,0],[0,3],[0,6],[3,0],[3,6],[3,12]]){
   const rows=R.test.historyRows(board,flop,turn);
   assert.equal(rows.length,1081);
   const factor=removal(rows);
   const pct=rows.map(({value})=>rows.reduce((n,r)=>n+(r.value<value?1:r.value===value ? .5 : 0),0)/rows.length);
   const high=rows.filter((_,i)=>pct[i]>=.8),low=rows.filter((_,i)=>pct[i]<=.3);
   const mass=group=>group.reduce((sum,r)=>sum+r.weight,0);
   rows.forEach(({cards,weight,equity,value},i)=>{
     const blocked=r=>r.cards.some(c=>cards.includes(c));
     const share=group=>mass(group.filter(blocked))/mass(group);
     const expected=Math.max(.65,Math.min(1.35,1+2*(share(high)-share(low))));
     assert.ok(Math.abs(factor(...cards,pct[i],weight)-expected)<1e-12);
     let units=0,total=0,n=0;
     for(const r of rows) if(!blocked(r)){
       n++;total+=r.weight;
       units+=r.weight*(1+Math.sign(value-r.value));
     }
     assert.equal(n,990);
     assert.ok(Math.abs(equity-units/(2*total))<1e-11);
   });
 }
 const line={board,profile:'Регуляр',flop:3,turn:6,bet:12};
 const first=R.build({...line,hero:ids('As 4d')});
 const second=R.build({...line,hero:ids('7h 8h')});
 // Changing hidden cards can remove hands and renormalize, never change BB policy.
 const index=new Map(second.range.map(r=>[r.cards.join(),r.weight]));
 const ratios=first.range.filter(r=>r.weight>0&&index.get(r.cards.join())>0).map(r=>r.weight/index.get(r.cards.join()));
 assert.ok(ratios.length>100 && Math.max(...ratios)-Math.min(...ratios)<1e-10);
 const hands=[0,6,12].map(t=>R.test.historyRows(board,3,t));
 const target=ids('Ah As');
 const weights=hands.map(rs=>rs.find(r=>r.cards.join()===target.join()).weight);
 assert.equal(new Set(weights).size,3);
 for(const r of hands[0]){
   const p=[0,6,12].reduce((sum,t)=>sum+R.test.btnAction(r.second,t,3),0);
   assert.ok(Math.abs(p-1)<1e-12);
 }
}

for(const m of ['check','lead','call','raise']) assert.ok(moves[m]>0);
{
 const paths=half=>[['check',0],['lead',half],['call',half],['raise',3*half]];
 const input={...sample,bet:undefined};
 for(const [flopMove,flop] of paths(3)){
   const half=3+flop;
   for(const [turnMove,turn] of [...paths(half),['call',2*half]]){
     const x={...input,flop,turn,flopMove,turnMove};
     const s=R.build(x,()=>.999999);
     assert.equal(s.stack*2+s.pot,200);
     assert.ok(s.bet<=s.stack);
     assert.ok(s.range.every(r=>r.weight>=0)&&s.range.some(r=>r.weight===0)&&s.range.some(r=>r.weight>0));
     const forecast=R.publicForecast(x);
     for(const {size,probability} of forecast.bySize){
       assert.equal(probability===0,size*s.pot>s.stack);
     }
   }
 }
 const raised={...input,flop:9,flopMove:'raise',turn:36,turnMove:'raise'};
 assert.throws(()=>R.build({...raised,bet:64}));
 assert.throws(()=>R.build({...raised,flop:3}));
 assert.notDeepEqual(R.build({...input,flop:3,turn:0,flopMove:'lead',bet:6}).range,
   R.build({...input,flop:3,turn:0,flopMove:'call',bet:6}).range);
 const play=(...rolls)=>R.test.playStreet([0,5,10],[48,49],[1,2],R.test.profiles.Регуляр,undefined,()=>rolls.shift());
 assert.deepEqual(play(0,0),{move:'lead',amount:3});
 assert.deepEqual(play(.99,0),{move:'check',amount:0});
 assert.deepEqual(play(.99,.99,0,0),{move:'raise',amount:9});
 assert.deepEqual(play(.99,.99,.5),{move:'call',amount:3});
 assert.equal(play(.99,.99,.999),null);
 assert.equal(play(.99,.99,0,.999),null);
 assert.equal(play(0,.999),null);
 assert.equal(R.describe('raise',9),'BB чек, ты ставишь 3 ББ, BB рейз до 9 ББ, ты колл');
}

// Audit regression: a public pair must not make all pairs equivalent.
{
 const {streetInfo,profiles,leadChance,bbLikelihood,response}=R.test;
 const board=[24,11,46,27]; // 8c 4s Kh 8s
 const [low,over,boat]=[[0,1],[49,51],[44,45]].map(c=>streetInfo(board,c));
 assert.deepEqual([low,over,boat].map(x=>[x.strong,x.monster]),[[false,false],[true,false],[true,true]]);
 for(const g of Object.values(profiles)){
   const chances=[low,over,boat].map(x=>leadChance(x,g,'check'));
   assert.ok(chances[0]<chances[1] && chances[1]<chances[2]);
   for(const info of [low,over,boat]){
     assert.ok(leadChance(info,g,'check')>leadChance(info,g,'call'));
     for(const move of ['check','call','lead','raise']){
       const p=leadChance(info,g,move);
       const r=response(info,g,false,move);
       assert.ok(p>=0 && p<=1);
       assert.equal(bbLikelihood(info,'lead',g,false,move),p);
       assert.ok(Math.abs((1-p)*r.fold+['lead','call','raise'].reduce((sum,m)=>
         sum+bbLikelihood(info,m,g,false,move),0)-1)<1e-12);
     }
   }
 }
 const aa={model:'postflop-13',board:[...board,13],hero:[49,51],profile:'Осторожный',depth:200,
   flop:3,flopMove:'call',turn:18,turnMove:'raise',bet:24};
 const s=R.sensitivity(aa);
 assert.ok(s.cases.slice(0,3).every(c=>c.best==='call'));
 assert.equal(s.cases.find(c=>c.policy==='tight').best,'fold');
 assert.equal(s.stable,false);
 assert.equal(R.solve(R.build(aa)).ev,s.cases[1].ev);
}
