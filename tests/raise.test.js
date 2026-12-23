const assert=require('node:assert/strict'),T=require('../trainer-preview/tasks'),R=require('../trainer-preview/river');
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-8,x+' != '+y);
const common={version:1,model:'postflop-13',profile:'Маньяк',position:'HJ',depth:200,open:3,threeBet:false,
 hero:[9,11],board:[29,45,7,23,6],flop:0,flopMove:'check',turn:0,turnMove:'check',bet:2.17,mode:'river'};
function inspect(spec){
 const t=T.replay(spec),s=t.solution,r=s.raise,p=t.spot;
 assert.ok(r.to>p.bet&&r.to<=p.stack&&(r.to===p.stack||r.to>=2*p.bet));
 assert.ok(r.fold>=0&&r.fold<=1&&r.equity>=0&&r.equity<=1);
 const back=r.reraise;
 near(r.fold+r.call+(back?.probability??0),1);
 near(r.ev,r.fold*(p.pot+p.bet)+r.call*r.called+(back?back.probability*back.ev:0));
 if(r.to===p.stack)assert.equal(back,null);
 else{
   assert.ok(back.to>r.to&&back.to<=p.stack);
   assert.ok(back.to===p.stack||back.to>=2*r.to-p.bet);
   near(back.callEV,back.equity*(p.pot+2*back.to)-back.to);
   near(back.ev,Math.max(-r.to,back.callEV));
   near(back.foldEV,-r.to);
   assert.equal(back.action,back.callEV>=-r.to?'call':'fold');
 }
 if(r.to===p.stack||t.street==='river')near(r.called,r.equity*(p.pot+2*r.to)-r.to);
 for(const a of t.actions)near(T.grade(t,a).lossBB,s.stable?Math.max(...Object.values(s.evByAction))-s.evByAction[a]:0);
 return s;
}
const bluff=inspect(common);
assert.ok(bluff.raise.called<0&&bluff.raise.fold>bluff.raise.breakEven&&bluff.best==='raise');
const chop=inspect({...common,board:[32,36,40,44,48]});
near(chop.raise.fold,0);near(chop.raise.ev,chop.ev);
const turn={...common,mode:'turn-bet',board:[29,13,21,34],hero:[35,41],depth:50,open:2.5,threeBet:true,turn:null,turnMove:null};
near(inspect({...turn,bet:18}).raise.to,41.25);
for(const size of [1/3,.5,2/3,1]){
 const bet=Math.round(18*size*100)/100;
 inspect({...turn,bet});
 inspect({...turn,mode:'flop-bet',board:turn.board.slice(0,3),flop:null,flopMove:null,bet});
}
console.log('Raise math OK');
