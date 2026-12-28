const assert=require('node:assert/strict'),T=require('../trainer-preview/tasks'),C=require('../trainer-preview/coach'),R=require('../trainer-preview/river');
const spec={version:1,model:'postflop-13',profile:'Регуляр',position:'HJ',depth:100,open:3,threeBet:false,
 hero:[5,7],board:[44,37,22,0,34],flop:0,turn:3.25,flopMove:'check',turnMove:'lead',bet:4.33,mode:'river'};
const original=T.replay(spec),copy=JSON.stringify(original);
assert.equal(original.solution.best,'raise');
const r=original.solution.raise;
assert.ok(r.foldExample&&r.betterFolds>0&&r.betterFolds<=r.fold);
assert.ok(R.rank(spec.board.concat(r.foldExample))>R.rank(spec.board.concat(spec.hero)));
assert.match(C.explain(original,'fold').join(' '),/Смысл блефа/);
assert.match(C.blocker(original),/24 из 426/);
assert.equal(T.replay({...spec,bet:9.75}).solution.best,'fold');
for(const profile of Object.keys(R.notes).filter(n=>n!=='Любитель'))for(const bet of [4.33,6.5,8.67,9.75,13,19.5]){
 const t=T.replay({...spec,profile,bet});
 assert.deepEqual(t.spot.hero,spec.hero);
 assert.deepEqual(t.spot.board,spec.board);
 assert.equal(t.spot.turnMove,'lead');
 assert.equal(t.spot.pot,13);
 assert.ok(Math.abs(t.solution.hands.reduce((a,h)=>a+h.weight,0)-1)<1e-8);
 assert.ok(t.solution.checks.every(c=>Object.values(c.values).every(Number.isFinite)));
}
assert.equal(JSON.stringify(original),copy);
console.log('30 river comparisons OK');
