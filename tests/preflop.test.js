const assert=require('node:assert/strict');
const R=require('../trainer-preview/river.js');
let seed=123;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const base={board:[33,38,29,40,18],hero:[42,28],profile:'Регуляр',flop:0,turn:0};
const checked={};
function validate(s){
  const dead=s.position==='HU'?0:.5+s.limpers;
  const investment=Math.round((s.open+s.limpers)*(s.threeBet?(s.depth===50?3.5:4):1)*(s.fourBet?2.25:1)*100)/100;
  assert.ok(Math.abs(s.pot-2*(investment+s.flop+s.turn)-dead)<1e-9);
  assert.equal(s.stack,s.depth-investment-s.flop-s.turn);
  assert.ok(s.bet>0 && s.bet<=s.stack);
  assert.ok(Math.abs(s.pot+2*s.stack-2*s.depth-dead)<1e-9);
  assert.equal(s.range.length,990);
  const a=R.solve(s);
  assert.ok(Math.abs(a.ev-(a.equity*(s.pot+2*s.bet)-s.bet))<1e-9);
  assert.ok(Math.abs(s.range.reduce((sum,r)=>sum+r.weight,0)-1)<1e-10);
  assert.ok(R.sensitivity(s).stable);
}
for(const position of ['HU','BTN','CO','HJ']) for(const depth of [50,100,200])
 for(const open of [2.5,3]) for(const threeBet of [false,true]){
   const preset={position,depth,open,threeBet};
   const s=R.generate(rand,preset);
   for(const k of Object.keys(preset)) assert.equal(s[k],preset[k]);
   validate(s);
   const x={...base,...preset};
   const f=R.publicForecast(x);
   assert.ok(f.lead>0 && f.lead<1);
   for(const {amount,probability} of f.bySize){
     if(probability===0) assert.throws(()=>R.build({...x,bet:amount}));
     else assert.equal(R.build({...x,bet:amount}).bet,amount);
   }
 }
const co={...base,position:'CO',open:2.5,threeBet:true,depth:50,bet:6};
const short=R.build(co);
assert.equal(short.pot,18);
assert.equal(short.stack,41.25);
assert.equal(short.invested,8.75);
assert.throws(()=>R.build({...co,flop:27,turn:36}));
for(const diff of [{depth:0},{open:4},{threeBet:1},{position:'BB'}])
 assert.throws(()=>R.build({...base,...diff}));
const flat=R.build({...base,bet:2});
for(const diff of [{position:'HJ'},{threeBet:true},{depth:50},{open:2.5}])
 assert.notDeepEqual(flat.range,R.build({...base,...diff},()=>0).range);
for(let i=0;i<300;i++){
 const s=R.generate(rand);
 validate(s);
 for(const key of [s.position,s.depth,s.threeBet?'3bet':'flat']) checked[key]=(checked[key]||0)+1;
}
assert.equal(Object.keys(checked).length,9);
console.log('48 presets + 300 random hands',checked);

// Optional differential check against a trusted local copy of the previous engine.
if(process.argv[2]){
 const old=require(require('node:path').resolve(process.argv[2]));
 seed=123;
 for(let i=0;i<300;i++){
   const a=old.generate(rand), b=R.build({...a,model:'postflop-13'});
   assert.deepEqual(b.range.map(h=>h.cards),a.range.map(h=>h.cards));
   for(const key of ['pot','bet','stack']) assert.equal(b[key],a[key]);
   assert.equal(old.solve(a).ev,R.solve(a).ev);
 }
 console.log('300 legacy hands match on amounts, cards and EV with original weights');
}
