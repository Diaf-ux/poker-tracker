const R=require('../trainer-preview/river.js');
const boards=require('node:fs').readFileSync(0,'utf8').trim().split('\n').map(line=>line.split(' ').map(Number));
// HHEX permutes suits globally, irrelevant for rank and draw equality.
for(const profile of ['Осторожный','Регуляр','Агрессивный','Маньяк']){
  const totals=[0,0,0];
  for(const board of boards){
    const {bySize}=R.publicForecast({board,profile,flop:0,turn:0});
    for(const {size,probability} of bySize)
      totals[size<=0.5?0:size<1?1:2]+=probability;
  }
  const bets=totals.reduce((a,b)=>a+b);
  console.log(profile,boards.length,(100*bets/boards.length).toFixed(2),totals.map(x=>(100*x/bets).toFixed(2)));
}
