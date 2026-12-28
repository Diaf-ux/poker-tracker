const assert=require('node:assert/strict');
const L=require('../trainer-preview/preflop-lesson');
const P=require('../trainer-preview/preflop');
let seed=12345;
const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const seen=new Set(),answers=new Set();
let count=0;
for(const profile of P.profiles)for(let i=0;i<20;i++){
  const series=L.series(rng);
  assert.equal(new Set(series).size,5);
  for(const kind of series){
    const t=L.create(kind,profile,rng),{state:s,c,hero,freq}=t;
    assert.equal(s.players[t.rival],profile);
    assert.equal(c.pot,s.paid.reduce((a,b)=>a+b,0));
    assert(c.to<=s.depth&&c.call===s.price-c.paid);
    assert.equal(c.passive,['limp','limp','call','call','check'][kind]);
    assert.equal(t.actions.includes('fold'),kind!==4);
    assert.deepEqual(freq,P.matrix(s)[P.name(...hero)]);
    if(kind===3)assert(P.weights(s.history.slice(0,s.history.findIndex(e=>e.pos===c.pos)).reduce((state,e)=>P.step(state,e.action),P.start(s)),...hero).open>0);
    for(const a of t.actions){
      P.step(s,a);
      const {good}=L.grade(t,a);
      assert.equal(good,freq[a]===Math.max(...Object.values(freq))?true:freq[a]>0?null:false);
      answers.add(good);
      if(good)seen.add(a);
    }
    assert.doesNotMatch(L.explain(t,String).join(' '),/undefined|NaN/);
    count++;
  }
}
assert.equal(answers.size,3);
assert.deepEqual(seen,new Set(Object.keys(L.labels)));
console.log(count,'lessons OK');
