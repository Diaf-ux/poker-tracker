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
const results={},times=[];
for(let i=0;i<10000;i++){
 const start=performance.now(), s=R.generate(rand), a=R.solve(s);
 times.push(performance.now()-start);
 assert.ok(s.bet<=90 && s.bet>0 && s.pot>0);
 let sum=0,total=0;
 for(const {cards,weight} of s.range){
   assert.equal(new Set([...s.board,...s.hero,...cards]).size,9);
   const winner=R.rank([...s.board,...s.hero])>R.rank([...s.board,...cards]);
   sum+=weight*(winner?s.pot+s.bet:-s.bet);
   total+=weight;
 }
 assert.equal(a.ev,sum/total);
 assert.equal(a.best,sum>0?'call':'fold');
 results[a.best]=(results[a.best]||0)+1;
}
times.sort((a,b)=>a-b);
console.log(results,'ms median/p95',times[5000],times[9500]);
