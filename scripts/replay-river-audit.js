// Pass the local engine from d5745ca. Indices below refer only to this seeded series.
const assert=require('node:assert/strict');
const old=require(require('node:path').resolve(process.argv[2]));
const R=require('../trainer-preview/river.js');
const flagged=new Set([3,27,40,46,70,76,125,166,183,201,223,277,289,291,328,343,354,355,389,402,430,431,462,496,499]);
let seed=123, rejected=0, extra=0;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
for(let i=0;i<500;i++){
  const hand=old.generate(rand);
  if(i===430) assert.deepEqual(hand.hero,[49,51]);
  const {stable,cases}=R.sensitivity(hand);
  if(flagged.has(i)) assert.equal(stable,false,'Unexpectedly stable at '+i);
  if(!stable){
    rejected++;
    if(cases.slice(0,3).every(c=>c.best===cases[1].best))extra++;
  }
}
console.log({rejected,extra,flagged:flagged.size});
