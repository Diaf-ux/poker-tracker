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
const results={},times=[];
for(let i=0;i<300;i++){
 const start=performance.now(), s=R.generate(rand), a=R.solve(s);
 times.push(performance.now()-start);
 assert.ok(R.sensitivity(s).stable);
 assert.ok(s.bet<=90 && s.bet>0 && s.pot===6+2*(s.flop+s.turn));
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
console.log(results,'ms median/p95',times[150],times[285]);

{
 const input={board:[36,8,45,11,37],hero:[25,50],flop:0,turn:0,bet:6,profile:'Маньяк'};
 const {cases,stable}=R.sensitivity(input);
 assert.equal(stable,false);
 assert.equal(cases[1].ev,R.solve(R.build(input)).ev);
 assert.deepEqual(cases.map(c=>c.best),['fold','call','call']);
 assert.ok(Math.abs(cases[0].ev+0.32587148)<1e-7);
 const lead=R.leadProbability(input);
 assert.ok(lead>0 && lead<1 && lead>R.leadProbability({...input,bluffScale:0.5}));
 assert.throws(()=>R.sensitivity({...input,bet:undefined}));
 assert.throws(()=>R.build({...input,bluffScale:-1}));
}
{
 const args={board:[36,8,45,11,37],profile:'Регуляр',flop:0,turn:0};
 const forecast=R.publicForecast(args);
 assert.deepEqual(forecast,R.publicForecast({...args,hero:[25,50]}));
 assert.ok(forecast.lead>0 && forecast.lead<1);
 assert.ok(Math.abs(forecast.bySize.reduce((s,x)=>s+x.probability,0)-forecast.lead)<1e-12);
 assert.throws(()=>R.build(args));
}
{
 const args={board:[36,8,45,11,37],profile:'Регуляр',flop:0,turn:0};
 const {lead,bySize}=R.publicForecast(args);
 const large=bySize.filter(x=>x.size>=1).reduce((s,x)=>s+x.probability,0)/lead;
 assert.ok(large>0.06 && large<0.11);
 assert.ok(bySize[2].probability>bySize[1].probability);
 const fallback=R.generate(()=>0);
 assert.ok(R.sensitivity(fallback).stable);
}
