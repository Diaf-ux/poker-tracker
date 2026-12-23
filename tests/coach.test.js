const assert=require('node:assert/strict');
const T=require('../trainer-preview/tasks'),C=require('../trainer-preview/coach');
const input={version:1,model:'postflop-13',profile:'Телефон',position:'HU',depth:50,open:2.5,threeBet:false,hero:[31,32],board:[21,29,12,18,17],flop:0,turn:0,flopMove:'check',turnMove:'check',bet:5,mode:'river'};
const control=T.replay(input);
const text=C.explain(control,'call').join(' ');
assert.match(text,/две пары.*кикер 10/);
assert.match(text,/восьмёрка или шестёрка/);
assert.match(text,/5 ББ.*2,05 ББ/);
const split=T.replay({...input,hero:[31,33],board:[32,36,40,44,48]});
assert.match(C.explain(split,'call')[0],/делите банк/);
const uncertain=T.replay({...input,profile:'Маньяк',position:'HJ',depth:200,open:3,hero:[9,11],board:[29,45,7,23,6],bet:2.17});
assert.match(C.explain(uncertain,'raise')[1],/Если BB чаще уравнивает рейз/);
let seed=121,n=0;
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(const mode of ['river','turn-all-in','turn-bet','flop-bet']){
 for(let i=0;i<(mode==='flop-bet'?1:6);i++){
  const t=T.create(mode,{random}),before=JSON.stringify(t.solution);
  for(const a of t.actions){
   const lines=C.explain(t,a);
   assert.ok(lines.length>=2&&lines.length<=3);
   assert.doesNotMatch(lines.join(' '),/undefined|NaN|Infinity|\[object|EV/);
   assert.deepEqual(C.explain(t,a),lines);
   n++;
  }
  assert.equal(JSON.stringify(t.solution),before);
 }
}
console.log(n,'explanations OK');
