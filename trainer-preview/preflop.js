// Home cash, no rake/ante, equal stacks. See docs/trainer-preflop.md.
// All strategic frequencies are authored priors, not solved EVs.
const Preflop = (() => {
  'use strict';
  const version='home-cash-4', ranks='AKQJT98765432';
  const sizes=[2.5,3,5,10], depths=[50,100,200];
  const six=['UTG','HJ','CO','BTN','SB','BB'];
  // Relative entry thresholds: rows/columns A..2; suited above diagonal.
  // Lower = stronger. These are scores, NOT percentiles or probabilities.
  const grid=[
    [ 0, 1, 2, 4, 6,11,13,15,16,12,16,18,19],
    [ 2, 0, 5, 7,10,16,20,24,27,29,31,34,36],
    [ 6,11, 1, 8,12,18,25,30,34,38,41,44,47],
    [10,16,18, 2,11,17,24,33,40,47,51,54,57],
    [15,22,25,23, 4,14,21,29,39,50,57,62,65],
    [24,31,34,32,28, 6,18,25,35,46,57,66,72],
    [27,38,43,41,37,34, 9,20,27,37,48,61,73],
    [30,46,52,55,49,45,39,12,22,31,42,55,68],
    [33,52,60,67,62,58,50,46,15,24,34,47,61],
    [32,56,66,74,78,71,63,59,48,17,28,39,52],
    [38,62,73,81,86,87,79,71,64,55,20,36,46],
    [42,68,80,89,93,95,91,85,78,69,62,24,50],
    [46,75,87,94,98,99,97,96,92,84,76,71,26]
  ];
  // open adjustment, open-limp share, overlimp, defend, aggression, traps
  const profiles={
    'Регуляр':[0,0,0,0,1,.02],
    'Осторожный':[-5,.03,-5,-5,.56,.04],
    'Агрессивный':[5,.02,1,3,1.35,.01],
    'Маньяк':[16,.09,8,13,2.1,.03],
    'Телефон':[2,.42,18,18,.38,.09],
    'Любитель':[0,.61,23,9,.48,.12]
  };
  const names=Object.keys(profiles);
  const combinations=Array.from({length:169},()=>[]);
  function id(a,b){
    if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>51||b>51||a===b)
      throw Error('Invalid hole cards');
    const x=12-(a>>2),y=12-(b>>2),i=Math.min(x,y),j=Math.max(x,y);
    return a%4===b%4 ? 13*i+j : 13*j+i;
  }
  for(let a=0;a<52;a++)for(let b=a+1;b<52;b++)combinations[id(a,b)].push([a,b]);
  const classes=combinations.map((combos,k)=>{
    const x=Math.floor(k/13),y=k%13,i=Math.min(x,y),j=Math.max(x,y);
    const pair=i===j,suited=x<y;
    return {name:ranks[i]+ranks[j]+(pair?'':suited?'s':'o'),i,j,pair,suited,
      spec:(pair&&i>=7)||(suited&&i>=4&&j-i<=2),wheel:suited&&i===0&&j>=9,
      score:grid[x][y],count:combos.length};
  });
  const clamp=x=>Math.max(0,Math.min(1,x));
  const mix=(score,limit,width=4)=>clamp(.5+(limit-score)/(2*width));
  const round=x=>Math.round(x*100)/100;
  const sum=a=>round(a.reduce((x,y)=>x+y,0));
  function start({format='6max',depth=100,open=3,players={},previous=false,adapt=true}={}){
    if(!depths.includes(depth)||!sizes.includes(open)||!['6max','HU'].includes(format))throw Error('Unsupported preset');
    const seats=format==='HU'?['BTN','BB']:six.slice();
    for(const [seat,name] of Object.entries(players))
      if(!seats.includes(seat)||!names.includes(name))throw Error('Invalid player');
    const paid=seats.map((_,i)=>i===seats.length-1?1:i===seats.length-2 ? .5 : 0);
    return {version,previous,adapt,format,depth,open,seats,players:{...players},paid,active:seats.slice(),
      queue:seats.slice(),price:1,lastRaise:1,raises:0,limpers:0,callers:0,aggressor:null,history:[]};
  }
  function context(s){
    if(s.version!==version||!s.queue.length)throw Error('No pending decision');
    const pos=s.queue[0],paid=s.paid[s.seats.indexOf(pos)],bb=pos==='BB',sb=pos==='SB';
    const hu=s.format==='HU',early=['UTG','HJ'].includes(s.aggressor);
    const ip=hu?!bb:bb?s.aggressor==='SB':!sb&&(['BB','SB'].includes(s.aggressor)||six.indexOf(pos)>six.indexOf(s.aggressor));
    const call=round(s.price-paid),pot=sum(s.paid);
    const prior=s.raises===0?(s.limpers?'isolate':'open'):['','threeBet','fourBet','jam'][s.raises];
    let to;
    if(!s.raises)to=s.open+(s.limpers?s.limpers+Number(bb||sb):0);
    else if(s.raises===1)to=s.price*((ip?3:s.depth===50?3.5:4)+s.callers);
    else if(s.raises===2)to=s.price*(ip?2.25:2.6)+s.callers*s.price;
    else to=s.depth;
    to=Math.min(s.depth,Math.max(round(to),round(s.price+s.lastRaise)));
    if(s.raises>=2&&to>=.6*s.depth)to=s.depth;
    const profile=s.players[pos]||'Регуляр';
    return {pos,paid,bb,sb,hu,ip,early,profile,call,pot,price:s.price,
      raise:s.price===s.depth?null:prior,to:s.price===s.depth?null:to,
      passive:!call?'check':s.raises?'call':'limp'};
  }
  function step(s,action){
    const c=context(s),pos=c.pos;
    const raise=!!c.raise&&action===c.raise,fold=action==='fold';
    if(!raise&&!(fold&&c.call>0)&&action!==c.passive)throw Error('Illegal action: '+action);
    const paid=s.paid.slice(),active=s.active.filter(x=>!fold||x!==pos);
    const to=raise?c.to:fold?c.paid:s.price;
    paid[s.seats.indexOf(pos)]=to;
    let queue=s.queue.slice(1);
    if(raise){
      const k=active.indexOf(pos);
      queue=active.slice(k+1).concat(active.slice(0,k));
    }
    if(active.length===1)queue=[];
    const history=s.history.concat({pos,action,to,added:round(to-c.paid),pot:sum(paid)});
    return {...s,paid,active,queue,history,price:raise?to:s.price,
      lastRaise:raise?round(to-s.price):s.lastRaise,aggressor:raise?pos:s.aggressor,
      raises:s.raises+Number(raise),limpers:s.limpers+Number(action==='limp'),
      callers:raise?0:s.callers+Number(action==='call')};
  }
  // Six-max first-in only. Consensus, split, situational and fringe.
  // Empty cells fold at the reference depth. See docs/trainer-preflop.md.
  const tiers={
    UTG: [
      'AA AKs AQs AJs ATs AKo KK KQs KJs KTs AQo QQ QJs JJ JTs TT 99 88 77',
      'A9s A8s A7s A6s A5s A4s A3s A2s K9s K8s K7s KQo QTs Q9s AJo T9s',
      'K6s K5s KJo ATo 66 55',
      '',
    ],
    HJ: [
      'AA AKs AQs AJs ATs A9s A8s AKo KK KQs KJs KTs AQo KQo QQ QJs QTs AJo JJ JTs TT T9s 99 88 77 66',
      'A7s A6s A5s A4s A3s A2s K9s K8s K7s K6s Q9s Q8s KJo QJo J9s ATo KTo 55',
      'K5s K4s QTo T8s A9o 98s 87s 44 33',
      '',
    ],
    CO: [
      'AA AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s AKo KK KQs KJs KTs K9s K8s K7s K6s AQo KQo QQ QJs QTs Q9s AJo KJo JJ JTs J9s ATo TT T9s 99 98s 88 87s 77 76s 66 55 44',
      'K5s K4s Q8s QJo J8s KTo QTo JTo T8s A9o A8o 33 22',
      'K3s K2s Q7s Q6s J7s 97s 65s A5o 54s',
      '',
    ],
    BTN: [
      'AA AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s AKo KK KQs KJs KTs K9s K8s K7s K6s K5s AQo KQo QQ QJs QTs Q9s Q8s Q7s Q6s Q5s AJo KJo QJo JJ JTs J9s J8s J7s J6s J5s ATo KTo QTo JTo TT T9s T8s T7s T6s A9o K9o J9o T9o 99 98s 97s A8o 88 87s 86s A7o 77 76s 75s 66 65s 55 54s 44 33 22',
      'K4s K3s K2s Q4s Q3s Q9o 96s K8o 98o A6o A5o A4o A3o',
      'Q2s J4s J3s T5s Q8o T8o 85s K7o 87o 74s 76o 64s 53s 43s A2o',
      'T4s 95s J8o 97o',
    ],
    SB: [
      'AA AKs AQs AJs ATs A9s A8s A7s A6s A5s A4s A3s A2s AKo KK KQs KJs KTs K9s K8s K7s K6s K5s AQo KQo QQ QJs QTs Q9s Q8s Q7s Q6s AJo KJo QJo JJ JTs J9s J8s J7s J6s ATo KTo QTo JTo TT T9s T8s T7s T6s A9o K9o Q9o J9o T9o 99 98s 97s A8o K8o 88 87s 86s A7o 77 76s A6o 66 65s A5o 55 54s A4o 44 A3o 33 22',
      'K4s K3s K2s Q5s Q4s Q3s Q2s J5s T5s 96s 98o 75s 64s A2o',
      'J4s J3s Q8o J8o T8o 85s K7o 87o 74s K6o 53s 43s',
      '',
    ],
  };
  const openings=Object.fromEntries(Object.entries(tiers).map(([pos,lists])=>{
    const row=new Map();
    lists.forEach((list,i)=>{
      for(const name of list.split(' ').filter(Boolean))row.set(name,i);
    });
    return [pos,row];
  }));
  // Other seats between opener and BB. BB is always provided separately.
  function followers(pos,random){
    if(!six.includes(pos))throw Error('Unknown opener');
    return Object.fromEntries(six.slice(six.indexOf(pos)+1,-1).map(seat=>
      [seat,random?names[Math.floor(random()*names.length)]:'Регуляр']));
  }
  // Teaching adjustments in percentage points, not empirical frequencies.
  // Strong high cards/pairs can benefit from calls. Weak steals cannot.
  function adjustment(s,c,h){
    if(!s.adapt||s.previous||c.hu||s.raises||s.limpers||h.score<=6)return 0;
    const value=h.pair&&h.i<=7 || h.i<=1&&h.j<=4;
    let points=0;
    for(const seat of s.queue.slice(1)){
      const style=s.players[seat]||'Регуляр';
      const factor=seat==='BB'?1:seat==='SB'?.65:.8;
      const change=style==='Осторожный'?12:style==='Маньяк'?-20:
        style==='Агрессивный'?-12:style==='Телефон'?(value?10:-10):
        style==='Любитель'?(value?6:-5):0;
      points+=factor*change;
    }
    return Math.max(-30,Math.min(25,Math.round(points)))/100;
  }
  function opening(s,c,h,loose,deep){
    const tier=openings[c.pos].get(h.name);
    // Positive margin above 1 keeps premiums open even for large sizes.
    const base=tier===0?1+Math.max(0,12-h.score)/12:
      tier===1?.65:tier===2?.25:tier===3?.1:
      Math.min(0,(22-h.score)/20);
    const price=({2.5:0,3:.1,5:.45,10:.9})[s.open]-(c.sb?.1:0);
    const depth=deep*(h.spec?.3:h.suited?.1:0);
    const raw=base+depth-price+loose/25;
    // Do not turn a hand outside the baseline range into an automatic steal.
    const delta=raw>0 ? adjustment(s,c,h) : 0;
    return clamp(Math.round((raw+delta)*100)/100);
  }
  function policy(s,c,h){
    const [loose,limp,over,defend,agg,trap]=profiles[c.profile];
    const deep=s.depth===50?-1:s.depth===200?1:0;
    const score=h.score-deep*(h.spec?3:h.suited?1:0);
    const premium=h.score<=1, blocker=h.wheel||(!h.pair&&h.i===0&&h.j<=4);
    let aggressive,enter;
    if(!s.raises){
      const penalty=({2.5:-1,3:0,5:4,10:10})[s.open];
      const limit=(c.hu?65:({UTG:17,HJ:21,CO:29,BTN:44,SB:35,BB:24})[c.pos])+loose-penalty;
      if(!s.limpers){
        const open=c.hu||s.previous?mix(score,limit):opening(s,c,h,loose,deep);
        const share=premium?(limp||c.hu||c.sb?trap:0):(c.hu ? .22 : c.sb ? .28 : limp);
        enter=clamp(open+share*(1-open)*mix(score,limit+24,9));
        aggressive=open*(1-share);
      }else{
        const iso=Math.min(limit,24+loose-penalty)-2*s.limpers-(c.bb||c.sb?3:0);
        aggressive=mix(score,Math.max(5,iso))*(premium?1-trap:Math.min(.98,.75*agg));
        const playable=26+over+(c.sb?12:0)+(h.spec?7:0)-(h.suited||h.pair?0:7);
        enter=c.bb?1:Math.max(aggressive,mix(score,playable,7));
      }
    }else{
      const size=Math.log2(s.price/2.5);
      const pressure=c.early?5:s.aggressor==='CO'?2:0;
      const rival=s.players[s.aggressor]||'Регуляр';
      const [width,,,,frequency]=profiles[rival];
      const adjust=s.raises===1?width*.22:3*(frequency-1);
      const cold=s.raises>=2 && !s.history.some(e=>e.pos===c.pos&&e.action!=='limp');
      const discount=(c.bb?10:c.sb?-3:0)+(c.hu?8:0);
      if(s.raises===1){
        const limit=26+discount+defend+adjust-pressure-9*size+(h.spec?2:0)-s.callers*2;
        const value=mix(score,Math.max(2,7+adjust*.45-pressure*.55-size),3);
        // Only suited connectors with enough playability can enter the bluff mix.
        // Taper light 3-bets against large opens and with shallow stacks.
        const candidate=h.spec&&h.suited&&h.score<=28;
        const bluff=blocker ? .22 : candidate ? .065*clamp((s.depth/s.price-5)/20) : 0;
        aggressive=premium?1-trap:clamp((value*.85+bluff/(1+size))*agg);
        enter=Math.max(aggressive,mix(score,Math.max(3,limit),6));
      }else if(s.raises===2){
        const limit=14+(c.ip?2:0)+defend*.45+adjust-(cold?7:0)-(h.spec&&s.price>=.25*s.depth?4:0)-4*Math.log2(s.price/10)-(s.aggressor==='BB'?0:2);
        aggressive=premium?1-trap:clamp((mix(score,2,2)*.7+(blocker ? .12 : 0))*agg);
        enter=Math.max(aggressive,mix(score,Math.max(2,limit),5));
      }else{
        const limit=5+defend*.18+adjust*.4-2*Math.log2(s.price/23)+(c.call/c.pot<.25?4:0);
        aggressive=premium ? .82 :clamp(mix(score,1,2)*agg);
        enter=Math.max(aggressive,mix(score,Math.max(1,limit),2));
      }
      if(!c.raise){
        aggressive=0;
        const odds=c.call/(c.pot+c.call);
        enter=premium?1:mix(h.score,Math.max(2,12-24*odds+defend*.2+adjust*.4+(s.raises===2?3:0)),3);
      }
    }
    const row={};
    if(c.call>0)row.fold=1-enter;
    row[c.passive]=enter-aggressive;
    if(c.raise)row[c.raise]=aggressive;
    return row;
  }
  function matrix(s){
    const c=context(s);
    return Object.fromEntries(classes.map(h=>[h.name,policy(s,c,h)]));
  }
  const name=(a,b)=>classes[id(a,b)].name;
  const weights=(s,a,b)=>policy(s,context(s),classes[id(a,b)]);
  function sample(s,a,b,random=Math.random){
    let u=random();
    if(!(u>=0&&u<1))throw Error('Invalid RNG');
    let last;
    for(const [action,p] of Object.entries(weights(s,a,b))){
      if(p>0)last=action;
      if((u-=p)<0)return action;
    }
    return last;
  }
  // Likelihood of this seat's observed actions, conditioning on the public line.
  function range(s,pos,blocked=[]){
    if(!s.seats.includes(pos)||new Set(blocked).size!==blocked.length||
      blocked.some(v=>!Number.isInteger(v)||v<0||v>=52))throw Error('Invalid range input');
    let state=start(s);
    const prior=classes.map(()=>1);
    for(const e of s.history){
      if(e.pos===pos){
        const c=context(state);
        classes.forEach((h,k)=>prior[k]*=policy(state,c,h)[e.action]);
      }
      state=step(state,e.action);
    }
    const dead=new Set(blocked),rows=[];
    let mass=0;
    combinations.forEach((pairs,k)=>{
      if(!prior[k])return;
      for(const [a,b] of pairs)if(!dead.has(a)&&!dead.has(b)){
        rows.push({cards:[a,b],weight:prior[k]});mass+=prior[k];
      }
    });
    if(!mass)throw Error('Impossible range');
    for(const r of rows)r.weight/=mass;
    return rows;
  }
  function deal(options={},random=Math.random){
    let state=start(options);
    const deck=Array.from({length:52},(_,i)=>i);
    const draw=()=>{const u=random();if(!(u>=0&&u<1))throw Error('Invalid RNG');return deck.splice(Math.floor(u*deck.length),1)[0]};
    const cards=Object.fromEntries(state.seats.map(pos=>[pos,[draw(),draw()]]));
    while(state.queue.length){
      const hand=cards[state.queue[0]];
      state=step(state,sample(state,...hand,random));
    }
    return {state,cards,pot:sum(state.paid)};
  }
  return {version,followers,start,step,context,weights,matrix,name,range,sample,deal,profiles:names.slice()};
})();
if(typeof module!=='undefined')module.exports=Preflop;
