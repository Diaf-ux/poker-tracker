// node scripts/river-audit.js /path/to/phh-dataset/data/pluribus
// Parser specific to the fixed, single-line PHH export in the pinned dataset.
const fs=require('node:fs'), assert=require('node:assert/strict');
const R=require('../trainer-preview/river.js');
const root=process.argv[2], groups={};
const list=(text,key)=>JSON.parse(text.match(new RegExp('^'+key+' = (.+)$','m'))[1].replaceAll("'",'"'));
const cards=s=>s.match(/../g).map(([r,c])=>'23456789TJQKA'.indexOf(r)*4+'cdhs'.indexOf(c));
let count=0;
for(const dir of fs.readdirSync(root).sort()) for(const file of fs.readdirSync(root+'/'+dir).sort()){
  if(!file.endsWith('.phh')) continue;
  const text=fs.readFileSync(root+'/'+dir+'/'+file,'utf8');
  count++;
  const players=list(text,'players');
  if(players[1]==='Pluribus') continue;
  const actions=list(text,'actions');
  const line=actions.slice(6).join('|');
  const match=line.match(/^(?:p[3-5] f\|)*(p[3-6]) cbr (\d+)\|(?:p[4-6] f\|)*p1 f\|p2 cc\|d db (\w{6})\|p2 cc\|\1 cc\|d db (\w{2})\|p2 cc\|\1 cc\|d db (\w{2})\|p2 (cc|cbr \d+)(?:\||$)/);
  if(!match) continue;
  const [,ip,open,f,t,r,action]=match;
  const hero=cards(actions[Number(ip[1])-1].split(' ')[3]),board=cards(f+t+r);
  const bet=Number(action.split(' ')[1]||0);
  const outcome=Math.sign(R.rank([...hero,...board])-R.rank([...cards(actions[1].split(" ")[3]),...board]));
  const predictions=['Осторожный','Регуляр','Агрессивный','Маньяк'].map(profile=>
    R.leadProbability({hero,board,profile,flop:0,turn:0}));
  for(const name of ['all',ip==='p6'?'BTN':'early',ip==='p6'&&open==='300'?'BTN3':null]){
    if(!name)continue;
    const g=groups[name]??={n:0,bets:0,pot:0,results:[0,0,0],pred:[0,0,0,0]};
    g.n++;
    if(bet){g.bets++;g.results[1+outcome]++;}
    if(bet===2*Number(open)+50)g.pot++;
    predictions.forEach((v,i)=>g.pred[i]+=v);
  }
}
assert.equal(count,10000);
for(const [name,g] of Object.entries(groups)) console.log(name,g.n,g.bets,g.pot,g.results,g.pred.map(p=>(100*p/g.n).toFixed(2)));
console.log(R.sensitivity({board:[36,8,45,11,37],hero:[25,50],flop:0,turn:0,bet:6,profile:'Маньяк'}));
