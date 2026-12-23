// python3 scripts/cash-audit.py ../hh/hhdb_sample --turn | node scripts/turn-audit.js
// Average over the BB defense range after BB checks the flop. No hidden cards.
const {profiles,streetInfo,leadChance,bbWeight,preflop}=require('../trainer-preview/river.js').test;
const p=preflop({position:'BTN'}), people=Object.entries(profiles);
const groups={};
for(const line of require('node:fs').readFileSync(0,'utf8').trim().split('\n')){
  const [stake,bet,...board]=line.split(' ').map(Number);
  if(board.length!==4 || ![0,1].includes(bet)) throw Error('Expected stake, bet indicator and four cards');
  const sums=people.map(()=>[0,0]);
  for(let a=0;a<51;a++) for(let b=a+1;b<52;b++){
    if(board.includes(a)||board.includes(b)) continue;
    const first=streetInfo(board.slice(0,3),[a,b]),turn=streetInfo(board,[a,b]);
    for(let i=0;i<people.length;i++){
      const [profile,g]=people[i];
      const w=bbWeight(p,profile,a,b)*(1-leadChance(first,g));
      sums[i][0]+=w; sums[i][1]+=w*leadChance(turn,g,'check');
    }
  }
  for(const key of [stake,'all']){
    const row=groups[key]??=Array(people.length+2).fill(0);
    row[0]++;row[1]+=bet;
    sums.forEach(([w,m],i)=>row[2+i]+=m/w);
  }
}
console.log('limit, n, bets, observed %,',Object.keys(profiles).join(', '));
for(const [key,[n,b,...pred]] of Object.entries(groups))
  console.log(key,n,b,...[b,...pred].map(v=>(v*100/n).toFixed(2)));
