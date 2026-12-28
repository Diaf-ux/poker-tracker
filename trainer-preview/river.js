// Card ids: rank * 4 + suit. Higher scores win, including all kickers.
const River = (() => {
  const PF=typeof module==='undefined'?Preflop:require('./preflop.js');
  const currentModel='postflop-17',priorRiver='postflop-16',staticModel='postflop-15',previousModel='postflop-14',legacyModel='postflop-13';
  const ranks = '23456789TJQKA', suits = '♣♦♥♠';
  const face = c => ranks[c >> 2] + suits[c % 4];
  const deck = Array.from({length:52}, (_,i)=>i);
  function check(cards, n) {
    if (cards.length!==n || new Set(cards).size!==n || cards.some(c=>!Number.isInteger(c)||c<0||c>=52))
      throw Error('Некорректная комбинация карт');
  }
  function rank(cards) {
    if(cards.length<5||cards.length>7) throw Error('Expected 5–7 cards');
    check(cards,cards.length);
    const counts = Array(15).fill(0), suited=[[],[],[],[]];
    for (const c of cards) {
      const r=(c>>2)+2;
      counts[r]++;
      suited[c%4].push(r);
    }
    const all=[], pairs=[], trips=[], quads=[];
    for(let r=14;r>=2;r--) {
      if(counts[r]) all.push(r);
      if(counts[r]>=2) pairs.push(r);
      if(counts[r]>=3) trips.push(r);
      if(counts[r]===4) quads.push(r);
    }
    function straight(rs) {
      let run=1;
      for(let i=1;i<rs.length;i++) {
        run=rs[i-1]===rs[i]+1 ? run+1 : 1;
        if(run===5) return rs[i]+4;
      }
      return rs[0]===14 && run===4 && rs.at(-1)===2 ? 5 : 0;
    }
    const score=(category,...ks)=>category*15**5+(ks[0]||0)*15**4+
      (ks[1]||0)*15**3+(ks[2]||0)*225+(ks[3]||0)*15+(ks[4]||0);
    const flush=suited.find(a=>a.length>=5)?.sort((a,b)=>b-a);
    if(flush && straight(flush)) return score(8,straight(flush));
    if(quads.length) return score(7,quads[0],all.find(r=>r!==quads[0]));
    if(trips.length && pairs.length>=2) return score(6,trips[0],pairs.find(r=>r!==trips[0]));
    if(flush) return score(5,...flush);
    if(straight(all)) return score(4,straight(all));
    if(trips.length) return score(3,trips[0],...all.filter(r=>r!==trips[0]).slice(0,2));
    if(pairs.length>=2) return score(2,pairs[0],pairs[1],all.find(r=>!pairs.slice(0,2).includes(r)));
    if(pairs.length) return score(1,pairs[0],...all.filter(r=>r!==pairs[0]).slice(0,3));
    return score(0,...all);
  }
  function solve({hero,board,range,pot,bet}) {
    check(hero,2); check(board,5);
    if(!range.length || ![pot,bet].every(n=>Number.isFinite(n)&&n>0)) throw Error('Invalid spot');
    const h=rank([...hero,...board]), seen=new Set();
    let total=0, units=0;
    const hands=range.map(({cards,weight})=>{
      check([...board,...hero,...cards],9);
      const key=cards.slice().sort().join();
      if(seen.has(key)||!Number.isFinite(weight)||weight<0) throw Error('Invalid range');
      seen.add(key);
      const value=rank([...board,...cards]);
      const outcome=Math.sign(h-value);
      total+=weight;
      units+=(1+outcome)*weight; // win 2, split 1, loss 0
      return {cards,weight,outcome,value};
    });
    if(!(total>0))throw Error('Empty probability mass');
    const finalPot=pot+2*bet;
    const ev=(units*finalPot-2*bet*total)/(2*total);
    return {hands,equity:units/(2*total),threshold:bet/finalPot,ev,
      best:Math.abs(ev)<1e-10?'either':ev>0?'call':'fold'};
  }
  // Training priors. The 3-bet mix controls task sampling, not player statistics.
  // Flat weights: QQ+/AK, other pairs, suited, broadway, Ax, connected, rest.
  const profiles={
    'Осторожный':{
      defense:{flop:{call:0.85,raise:0.65},turn:{call:0.72,raise:0.6},river:{checkCall:0.72,call:0.6,raise:0.55}},
      overplay:0.01,
      note:'Выбирает сильные стартовые руки. На тёрне часто сдаётся под давлением, на ривере редко блефует.',
      flat:[.20,.60,.25,.40,.10,.06,.015],threeBetMix:.20,threeBetWidth:.625,
      flop:{lead:.775,raise:.775,callOdds:.85,air:.25},
      turn:{lead:.70,probe:.825,raise:.70,callOdds:.72,air:.20},
      river:{bluff:.25,value:.95,large:.90}
    },
    'Регуляр':{
      defense:{flop:{call:1,raise:1},turn:{call:1,raise:1},river:{checkCall:1,call:0.95,raise:1}},
      overplay:0.02,
      note:'Защищает BB избирательно. После чеков на флопе чаще забирает инициативу на тёрне.',
      flat:[.14,.55,.42,.46,.21,.13,.035],threeBetMix:.35,threeBetWidth:.85,
      flop:{lead:1,raise:1,callOdds:1,air:.7},
      turn:{lead:1,probe:.915,raise:1,callOdds:1,air:.7},
      river:{bluff:.7,value:1,large:1}
    },
    'Агрессивный':{
      defense:{flop:{call:1.05,raise:1.35},turn:{call:0.95,raise:1.3},river:{checkCall:0.95,call:0.9,raise:1.25}},
      overplay:0.04,
      note:'Часто делает чек-рейз с дро и продолжает давить на тёрне. На ривере охотнее ставит крупно.',
      flat:[.09,.46,.48,.41,.26,.21,.07],threeBetMix:.45,threeBetWidth:1.15,
      flop:{lead:1.25,raise:1.45,callOdds:1.05,air:1.3},
      turn:{lead:1.4,probe:1.035,raise:1.55,callOdds:.95,air:1.1},
      river:{bluff:1.3,value:1.1,large:1.18}
    },
    'Маньяк':{
      defense:{flop:{call:1.35,raise:1.75},turn:{call:1.25,raise:1.65},river:{checkCall:1.25,call:1.15,raise:1.55}},
      overplay:0.09,
      note:'Широко заходит в банк, часто атакует и способен крупно блефовать на ривере.',
      flat:[.07,.42,.60,.52,.45,.38,.20],threeBetMix:.55,threeBetWidth:1.75,
      flop:{lead:1.9,raise:1.9,callOdds:1.35,air:2.5},
      turn:{lead:1.8,probe:1.275,raise:1.75,callOdds:1.25,air:2.2},
      river:{bluff:2.5,value:1.15,large:1.35}
    },
    'Любитель':{
      defense:{flop:{call:1.55,raise:.5},turn:{call:1.05,raise:.55},river:{checkCall:1.08,call:.9,raise:.62}},
      overplay:.07,threeBetMix:.14,
      note:'Часто заходит лимпом и смотрит флоп. Без попадания сдаётся на следующих улицах чаще Телефона.',
      flop:{lead:.66,raise:.5,callOdds:1.55,air:1.1},
      turn:{lead:.6,probe:.71,raise:.52,callOdds:1.05,air:.65},
      river:{bluff:.36,value:.85,large:.78}
    },
    'Телефон':{
      defense:{flop:{call:2.8,raise:0.42},turn:{call:2.5,raise:0.38},river:{checkCall:2.5,call:2.15,raise:0.32}},
      overplay:0.13,
      note:'Широко коллирует даже со слабой парой и дро. Редко повышает ставку и редко блефует на ривере.',
      flat:[.42,.84,.78,.81,.62,.56,.27],threeBetMix:.10,threeBetWidth:.25,
      flop:{lead:.55,raise:.32,callOdds:2.8,air:2.1},
      turn:{lead:.45,probe:.55,raise:.25,callOdds:2.5,air:1.6},
      river:{bluff:.12,value:.76,large:.68}
    }
  };
  // Reproduce the original four policies only inside historical stress cases.
  function auditStyle(style){
    const g=style.river.bluff, k=.65+.5*g;
    const street={lead:k,raise:k,callOdds:1,air:g};
    return {flop:street,turn:street,river:{bluff:g,value:1,large:1}};
  }
  const notes=Object.freeze(Object.fromEntries(Object.entries(profiles).map(([k,v])=>[k,v.note])));
  function callWeight(profile,a,b){
    const hi=b>>2,lo=a>>2;
    const premium=(hi===lo && hi>=10)||(hi===12 && lo>=11);
    const group=premium?0:hi===lo?1:a%4===b%4?2:lo>=8?3:hi===12?4:hi-lo<=2?5:6;
    return profiles[profile].flat[group];
  }
  // Check-through on both streets only. Preserve each holding's lead rate.
  const sizingFactors=[.96,.96,2.31,.27,.27];
  const sizes=[1/3,1/2,2/3,1,1.5];
  const category=v=>Math.floor(v/15**5);
  function label(v){
    const c=category(v), high=ranks[Math.floor(v/15**4)%15-2];
    return ['Старшая карта','Пара','Две пары','Тройка','Стрит','Флеш','Фулл-хаус','Каре','Стрит-флеш'][c]+
      ([4,8].includes(c)?' до '+high.replace('T','10'):'');
  }
  // Rank masks: bit 0 is deuce, bit 12 ace. Include the wheel separately.
  const runs=[0x100f,...Array.from({length:9},(_,i)=>31<<i)];
  function draw(street,cards){
    let boardMask=0;
    const suits=[0,0,0,0];
    for(const c of street){boardMask|=1<<(c>>2);suits[c%4]++;}
    let mask=boardMask,flush=false;
    for(const c of cards){mask|=1<<(c>>2);suits[c%4]++;}
    for(const c of cards) if(suits[c%4]===4) flush=true;
    let outs=0;
    for(const run of runs){
      const missing=run & ~mask;
      if(!missing){outs=0;break;} // already a straight
      if(!(missing & (missing-1)) && (run & mask & ~boardMask)) outs|=missing;
    }
    return {flush,straight:!!outs,multiple:!!(outs & (outs-1))};
  }
  function missedFactor(d,made){
    if(made>=4) return 0;
    if(d.flush && d.straight) return .24;
    if(d.flush || d.multiple) return .22;
    return d.straight ? .12 : .045;
  }
  // Compatibility only: postflop-13 replay.
  function openBTN(a,b){
    const hi=b>>2,lo=a>>2;
    if(hi===lo || hi===12 || lo>=8) return .98;
    if(a%4===b%4) return hi>=10 || hi-lo<=3 ? .90 : .52;
    return hi>=10 || (hi>=7 && hi-lo<=2) ? .65 : .11;
  }
  // The curriculum selects a public path. Compile private priors from
  // precisely the actions taken by each player, before seeing any board.
  const paths=new Map(),priors=new WeakMap();
  function preflop({position='HU',depth=100,open=3,threeBet=false,profile='Регуляр',
                    model=currentModel,behind={},limpers=0,fourBet=false}={}){
    const legacy=model===legacyModel;
    if(![legacyModel,previousModel,staticModel,priorRiver,currentModel].includes(model)||!['HU','BTN','CO','HJ'].includes(position)||
       ![50,100,200].includes(depth)||!(legacy?[2.5,3]:[2.5,3,5,10]).includes(open)||
       typeof threeBet!=='boolean'||typeof fourBet!=='boolean'||(fourBet&&!threeBet)||
       !Number.isInteger(limpers)||limpers<0||limpers>({HU:0,HJ:1,CO:2,BTN:3})[position]||
       (legacy&&(limpers||fourBet))||!Object.hasOwn(profiles,profile))throw Error('Invalid preflop');
    const adaptive=(model===currentModel||model===priorRiver)&&position!=='HU'&&!limpers;
    const seats=adaptive?PF.followers(position):{};
    if(!behind||typeof behind!=='object'||Array.isArray(behind))throw Error('Invalid seats');
    for(const [seat,name] of Object.entries(behind)){
      if(!Object.hasOwn(seats,seat)||!PF.profiles.includes(name))throw Error('Invalid player behind');
      seats[seat]=name;
    }
    const dead=position==='HU'?0:.5+limpers;
    if(legacy){
      if(profile==='Любитель')throw Error('Profile not in legacy model');
      const invested=threeBet ? (depth===50 ? open*3.5 : open*4) : open;
      return {model,position,depth,open,threeBet,dead,invested,base:2*invested+dead};
    }
    const key=[model,position,depth,open,threeBet,profile,limpers,fourBet,...Object.values(seats)].join('/');
    if(paths.has(key))return paths.get(key);
    const hu=position==='HU',hero=hu?'BTN':position;
    const players={...seats,BB:profile};
    for(const seat of ['UTG','HJ','CO'].slice(0,limpers))players[seat]='Любитель';
    let line=PF.start({adapt:adaptive,previous:model===previousModel,format:hu?'HU':'6max',depth,open,players});
    const play=move=>{line=PF.step(line,move)};
    for(let i=0;line.queue[0]!==hero;i++)play(i<limpers?'limp':'fold');
    play(limpers?'isolate':'open');
    const opened=line.price;
    while(line.queue[0]!=='BB')play('fold');
    play(threeBet?'threeBet':'call');
    const reraised=line.price;
    for(let i=0;i<limpers;i++)play('fold');
    if(threeBet)play(fourBet?'fourBet':'call');
    if(fourBet)play('call');
    const invested=line.price,base=line.history.at(-1).pot;
    if(line.queue.length||line.active.length!==2||base!==2*invested+dead||invested>=depth)
      throw Error('No heads-up postflop');
    const p=Object.freeze({model,position,depth,open,threeBet,limpers,fourBet,opened,reraised,dead,invested,base,profile,...(adaptive?{behind:Object.freeze(seats)}:{})});
    const compile=pos=>{
      const w=new Float64Array(52*52);
      for(const {cards:[a,b],weight} of PF.range(line,pos))w[52*a+b]=w[52*b+a]=weight;
      return w;
    };
    priors.set(p,{ip:compile(hero),bb:compile('BB')});
    if(paths.size>=24)paths.delete(paths.keys().next().value);
    paths.set(key,p);
    return p;
  }
  function presetFor(random,profile,allIn=false){
    const pick=a=>a[Math.floor(random()*a.length)];
    const position=pick(['HU','BTN','CO','HJ']),depth=pick(allIn?[50,50,100]:[50,100,200]);
    // Lesson mix, not estimates of real table frequencies.
    const open=pick([2.5,3,2.5,3,2.5,3,2.5,3,5,10]);
    const limpers=position!=='HU'&&random()<.25?1+Math.floor(random()*({HJ:1,CO:2,BTN:3})[position]):0;
    const amount=open+limpers;
    const r=amount*(depth===50?3.5:4);
    const threeBet=random()<(allIn ? .75:profiles[profile].threeBetMix)&&r*2<depth;
    const fourBet=threeBet&&r*2.25*2<depth&&random()<.12;
    const behind=position!=='HU'&&!limpers?PF.followers(position,random):{};
    return preflop({position,depth,open,limpers,threeBet,fourBet,profile,behind});
  }
  // Relative frequencies for the observed opening and defense, not solver data.
  function ipWeight(p,a,b){
    if(p.model!==legacyModel)return priors.get(p).ip[52*a+b];
    const base=openBTN(a,b),hi=b>>2,lo=a>>2;
    const premium=(hi===lo && hi>=10)||(hi===12 && lo>=11);
    const suited=a%4===b%4;
    const tight={HU:0,BTN:.3,CO:.8,HJ:1.5}[p.position];
    const opening=Math.pow(base,1+tight)*(p.open===2.5?1+.15*(1-base):1);
    if(!p.threeBet) return opening;
    const speculative=(hi===lo || suited) && hi<10;
    const flat=premium ? .31 : hi===lo ? .76 : lo>=8 ? .62 : suited ? .33 : hi===12 ? .18 : .025;
    return opening*flat*(speculative ? (p.depth===50 ? .65 : p.depth===200 ? 1.2 : 1) : 1);
  }
  function bbWeight(p,profile,a,b){
    if(p.model!==legacyModel)return priors.get(p).bb[52*a+b];
    const hi=b>>2,lo=a>>2,suited=a%4===b%4;
    const premium=(hi===lo && hi>=10)||(hi===12 && lo>=11);
    const tight=p.position==='HJ' ? .65 : p.position==='CO' ? .82 : 1;
    const spec=suited || hi===lo;
    if(!p.threeBet){
      const flat=callWeight(profile,a,b);
      const depthFactor=spec && !premium ? (p.depth===50 ? .82 : p.depth===200 ? 1.1 : 1) : 1;
      return flat*depthFactor*(premium?1:tight)*(p.open===2.5 && !spec ? 1.15 : 1);
    }
    if(premium) return .78;
    const value=(hi===lo && hi>=7)||(hi===12 && lo>=9);
    const bluff=suited && (hi===12 || hi-lo<=2);
    return tight*(value ? .28 : bluff ? .10 : .018)*profiles[profile].threeBetWidth;
  }
  const betAmount=(pot,size)=>Math.round(pot*size*100)/100;
  // Sample from independent priors, then reject collisions between the hands.
  function sampler(weight){
    let total=0;
    const rows=[];
    for(let a=0;a<51;a++) for(let b=a+1;b<52;b++){
      total+=weight(a,b);
      rows.push({cards:[a,b],end:total});
    }
    return random=>{
      const ticket=random()*total;
      return rows.find(r=>r.end>ticket).cards.slice();
    };
  }
  function streetInfo(street,cards,policy){
    const made=category(rank([...street,...cards]));
    const d=draw(street,cards);
    const improving=made<4 && (d.flush||d.straight);
    const pair=(cards[0]>>2)===(cards[1]>>2);
    const connects=pair||street.some(c=>cards.some(x=>(x>>2)===(c>>2)));
    const ranks=street.map(c=>c>>2),distinct=new Set(ranks).size;
    const paired=distinct<street.length;
    const overpair=pair && (cards[0]>>2)>Math.max(...ranks);
    const topPair=cards.some(c=>(c>>2)===Math.max(...ranks)) && connects;
    // A public pair does not make a small pocket pair a strong two pair.
    const tripsOnBoard=ranks.some(r=>ranks.filter(x=>x===r).length>=3);
    const privateTrips=made===3 && !tripsOnBoard;
    const monster=made>=6 && !(made===7 && distinct===1);
    let strong=monster || (made>=4 && made<=5) || privateTrips ||
      (made===2 && !paired) || overpair || (made===2 && topPair);
    if(policy==='tight'||policy==='auditTight') strong=made>=3 || (made===2 && !paired);
    if(policy==='legacy') strong=made>=2 && (connects||made>=4);
    return {strong,monster:monster && policy!=='legacy' && policy!=='auditTight',connects,improving,d};
  }
  function btnAction(info,amount,previousBet,base=6){
    const {strong,connects,improving}=info;
    const bet=info.monster ? .88 : strong ? .78 : improving ? .61 : connects ? .46 : previousBet ? .26 : .33;
    if(!amount) return 1-bet;
    // Flop has one supported size. On turn split betting mass between half and pot.
    if(previousBet===undefined) return bet;
    const full=strong ? .54 : improving ? .39 : connects ? .18 : .31;
    return bet*(amount===base+2*previousBet ? full : 1-full);
  }
  // Weighted showdown equity vs BTN. For each tie group count lower and
  // equal holdings, subtracting both blocked cards and correcting overlap.
  function equities(rows){
    const all=new Float64Array(52), lower=new Float64Array(52), same=new Float64Array(52);
    let total=0,below=0;
    for(const {cards:[a,b],weight:w} of rows){
      total+=w; all[a]+=w; all[b]+=w;
    }
    for(let i=0,j;i<rows.length;i=j){
      same.fill(0);
      let tied=0;
      for(j=i;j<rows.length && rows[j].value===rows[i].value;j++){
        const {cards:[a,b],weight:w}=rows[j];
        tied+=w; same[a]+=w; same[b]+=w;
      }
      for(let k=i;k<j;k++){
        const {cards:[a,b],weight:w}=rows[k];
        const win=below-lower[a]-lower[b],split=tied-same[a]-same[b]+w;
        rows[k].equity=Math.max(0,Math.min(1,(win+split/2)/(total-all[a]-all[b]+w)));
      }
      below+=tied;
      for(let k=i;k<j;k++){
        const {cards:[a,b],weight:w}=rows[k];
        lower[a]+=w; lower[b]+=w;
      }
    }
  }
  // Each completed street records the amount invested by EACH player.
  // A single raise to 3x is available against a half-pot bet.
  function validMove(move,amount,pot,isTurn){
    if(move==='check') return amount===0;
    if(move==='lead') return earlySizes.some(x=>betAmount(pot,x)===amount);
    if(move==='raise') return amount===1.5*pot;
    return move==='call' && (amount===pot/2 || (isTurn && amount===pot));
  }
  function leadChance(info,style,previousMove,threeBet=false,policy){
    if(previousMove==='check' && policy!=='passive'){
      // Turn probe after a missed flop c-bet. Only single-raised pots
      // have a population benchmark. Three-bet pots use a separate prior.
      const probe=info.monster ? .80 : info.strong ? .64 : info.improving ? .52 :
        info.connects ? .43 : .29;
      return Math.min(.95,probe*style.turn.probe*(threeBet ? .75 : 1));
    }
    const street=previousMove===undefined ? style.flop : style.turn;
    if(info.monster) return .32*street.lead;
    const base=info.strong ? .25 : info.improving ? .12 : info.connects ? .07 : .035;
    return base*street.lead;
  }
  function response(info,style,full,previousMove){
    const street=previousMove===undefined ? style.flop : style.turn;
    const {strong,connects,improving}=info;
    const raise=full ? 0 : (info.monster ? .42 : strong ? .31 : improving ? .16 : connects ? .035 : .014)*street.raise;
    const base=info.monster ? .99 : strong ? .86 : connects ? (full ? .52 : .76) :
      improving ? (full ? .32 : .58) : (full ? .012 : .035)*street.air;
    // Adjust call odds conditional on no raise. Leave the residual for folds.
    const adjusted=base*street.callOdds;
    const call=(1-raise)*adjusted/(1-base+adjusted);
    return {raise,call,fold:1-raise-call};
  }
  function continueBTN(info,raised){
    if(info.monster) return .995;
    if(info.strong) return .94;
    if(info.improving) return raised ? .48 : .69;
    if(info.connects) return raised ? .41 : .75;
    return raised ? .025 : .12;
  }
  function btnLikelihood(info,move,amount,previous,base){
    if(move==='lead') return continueBTN(info,false);
    if(move==='raise') return btnAction(info,amount/3,previous,base)*continueBTN(info,true);
    return btnAction(info,amount,previous,base);
  }
  function bbLikelihood(info,move,style,full,previousMove,threeBet,policy,pot,stack,amount){
    const lead=leadChance(info,style,previousMove,threeBet,policy);
    if(move==='lead') return lead*(amount===undefined?1:sizingWeight(info,pot,stack,amount));
    if(move==='check') return 1-lead;
    return (1-lead)*response(info,style,full,previousMove)[move];
  }
  function playStreet(street,hero,bb,style,previous,random,base=6,previousMove,threeBet){
    const half=base/2+(previous??0);
    const ip=streetInfo(street,hero),oop=streetInfo(street,bb);
    if(random()<leadChance(oop,style,previousMove,threeBet)){
      return random()<continueBTN(ip,false) ? {move:'lead',amount:half} : null;
    }
    const roll=random(),check=btnAction(ip,0,previous);
    if(roll<check) return {move:'check',amount:0};
    const full=previous!==undefined && roll>=check+btnAction(ip,half,previous,base);
    const {raise,call}=response(oop,style,full,previousMove);
    const reply=random();
    if(reply<raise) return random()<continueBTN(ip,true) ? {move:'raise',amount:3*half} : null;
    return reply<raise+call ? {move:'call',amount:full?2*half:half} : null;
  }
  function describe(move,amount,fmt=String){
    if(move==='lead') return 'BB ставит '+fmt(amount)+' ББ, ты колл';
    if(move==='raise') return 'BB чек, ты ставишь '+fmt(amount/3)+' ББ, BB рейз до '+fmt(amount)+' ББ, ты колл';
    return amount?'BB чек, ты ставишь '+fmt(amount)+' ББ, BB колл':'оба чек';
  }
  function historyRows(board,flop,turn,fm=flop?'call':'check',tm=turn?'call':'check',p=preflop(),policy){
    const free=deck.filter(c=>!board.includes(c)), rows=[];
    const f=board.slice(0,3),t=board.slice(0,4);
    for(let i=0;i<free.length;i++) for(let j=i+1;j<free.length;j++){
      const a=free[i],b=free[j],cards=[a,b];
      const first=streetInfo(f,cards,policy),second=streetInfo(t,cards,policy);
      const weight=ipWeight(p,a,b)*btnLikelihood(first,fm,flop,undefined,p.base)*btnLikelihood(second,tm,turn,flop,p.base);
      rows.push({cards,value:rank([...board,...cards]),weight,first,second});
    }
    rows.sort((a,b)=>a.value-b.value);
    equities(rows);
    return rows;
  }
  // Reuse public calculations for the three bluff scenarios of one task.
  let lastKey;
  const cached=new Map();
  function publicRows(board,flop,turn,fm,tm,p,policy){
    const key=[...board,flop,turn,fm,tm,p.position,p.open,p.depth,p.threeBet,p.model,p.profile,p.limpers,p.fourBet,...Object.values(p.behind??{})].join(',');
    if(key!==lastKey){
      cached.clear();
      lastKey=key;
    }
    const variant=policy==='auditThin'||policy==='auditBase' ? 'legacy' :
      ['tight','legacy','auditTight'].includes(policy)?policy:'base';
    if(!cached.has(variant)) cached.set(variant,historyRows(board,flop,turn,fm,tm,p,variant));
    return cached.get(variant);
  }
  function removal(rows){
    const high=new Float64Array(52),low=new Float64Array(52);
    let strong=0,weak=0;
    for(let i=0,j;i<rows.length;i=j){
      j=i+1;
      while(j<rows.length && rows[j].value===rows[i].value) j++;
      const pct=(i+j)/(2*rows.length);
      const bucket=pct>=.8?high:pct<=.3?low:null;
      if(!bucket) continue;
      for(let k=i;k<j;k++){
        if(bucket===high) strong+=rows[k].weight; else weak+=rows[k].weight;
      }
      for(let k=i;k<j;k++) for(const c of rows[k].cards) bucket[c]+=rows[k].weight;
    }
    return (a,b,pct,w)=>{
      if(!strong || !weak) return 1;
      const blockedStrong=(high[a]+high[b]-w*Number(pct>=.8))/strong;
      const blockedWeak=(low[a]+low[b]-w*Number(pct<=.3))/weak;
      return Math.max(.65,Math.min(1.35,1+2*(blockedStrong-blockedWeak)));
    };
  }
  // Both ranges condition on the complete observed line.
  function model({hero,board,profile,flop,turn,flopMove:fm=flop?"call":"check",turnMove:tm=turn?"call":"check",bluffScale=1,...options},publicOnly=false,policy){
    check(board,5);
    if(publicOnly) hero=[];
    else {check(hero,2);check([...hero,...board],7);}
    if(!Number.isFinite(bluffScale)||bluffScale<0||bluffScale>10) throw Error("Invalid bluff scale");
    const p=preflop({...options,profile});
    if(!Object.hasOwn(profiles,profile) || !validMove(fm,flop,p.base,false)||!validMove(tm,turn,p.base+2*flop,true)) throw Error('Invalid line');
    const pot=p.base+2*(flop+turn),stack=p.depth-p.invested-flop-turn;
    if(stack<betAmount(pot,sizes[0])) throw Error('No supported river bet');
    const rows=publicRows(board,flop,turn,fm,tm,p,policy),boardRank=rank(board);
    const audit=['auditBase','auditThin','auditTight'].includes(policy);
    const style=audit && profile!=='Телефон' ? auditStyle(profiles[profile]) : profiles[profile];
    const blocker=removal(rows);
    // A replay at 75% substitutes the 2/3 slot without changing generated lessons.
    const threeQuarter=options.bet===betAmount(pot,.75)&&options.bet<=stack;
    let totalPrior=0;
    const range=[], mass=sizes.map(()=>0),limit=sizes.filter(x=>betAmount(pot,x)<=stack).length;
    for(let start=0,end;start<rows.length;start=end){
      end=start+1;
      while(end<rows.length && rows[end].value===rows[start].value)end++;
      const strength=(start+end)/(2*rows.length);
      for(let k=start;k<end;k++){
        const {cards}=rows[k], [a,b]=cards;
        if(hero.includes(a)||hero.includes(b))continue;
        const {first,second,weight,equity}=rows[k];
        const prior=bbWeight(p,profile,a,b)*bbLikelihood(first,fm,style,false,undefined,p.threeBet,policy,p.base,p.depth-p.invested,flop)*
          bbLikelihood(second,tm,style,turn===p.base+2*flop,fm,p.threeBet,audit?'passive':policy,p.base+2*flop,p.depth-p.invested-flop,turn);
        totalPrior+=prior;
        const bluff=riverBluff(rows[k],end===rows.length,strength,blocker,style);
        const odds=new Float64Array(5);
        const norm=riverOdds(odds,equity,bluff*bluffScale,style,limit,
          policy==='thinValue'||policy==='auditThin',!flop&&!turn&&(!p.threeBet||audit||policy==='oldSizing'),madePair(rows[k].value,boardRank),threeQuarter);
        const weights=odds.map((x,i)=>{
          const w=prior*x/norm;
          mass[i]+=w;
          return w;
        });
        range.push({cards,weights,equity,nuts:end===rows.length});
      }
    }
    return {p,stack,pot,mass,range,totalPrior,lead:mass.reduce((sum,m)=>sum+m,0)/totalPrior};
  }
  function build(input,random=Math.random,policy){
    const {p,stack,pot,mass,range}=model(input,false,policy);
    let i=sizes.findIndex(s=>Math.abs(betAmount(pot,s)-input.bet)<1e-8);
    const custom=input.bet===betAmount(pot,.75)&&input.bet<=stack;
    if(custom)i=2;
    if(input.bet===undefined){
      let ticket=random()*mass.reduce((a,b)=>a+b,0);
      i=mass.findIndex(m=>(ticket-=m)<=0);
    }
    if(i<0 || !mass[i]) throw Error('Unsupported sizing');
    return {...input,...p,pot,stack,bet:custom?input.bet:betAmount(pot,sizes[i]),range:range.map(({cards,weights,equity,nuts})=>({cards:cards.slice(),equity,nuts,weight:weights[i]/mass[i]}))};
  }
  // Same board, line and bet. Also replay combinations from the prior audit:
  // old turn and sizing with old classes, thinner value or tighter classes.
  function scenarios(s){
    const list=[['lowBluff',.5],['highBluff',1.5],['thinValue',1],['tight',1],['legacy',1]];
    if(!s.flop) list.push(['passive',1]);
    if(!s.flop && !s.turn && s.threeBet) list.push(['oldSizing',1]);
    list.push(['auditBase',1]);
    list.push(['auditThin',1],['auditTight',1]);
    return list;
  }
  function evaluate(s,[policy,bluffScale],includeRaise=false){
    const spot=build({...s,bluffScale},Math.random,policy),r=solve(spot);
    const {ev,best,equity}=r;
    return {policy,bluffScale,ev,best,equity,raise:includeRaise?raisePlan(spot,r)?.ev:undefined};
  }
  function robust(spot,ev){
    return scenarios(spot).every(test=>evaluate(spot,test).ev*Math.sign(ev)>.01);
  }
  function generate(random=Math.random,preset,selected){
    const pick=a=>a[Math.floor(random()*a.length)];
    const profile=selected??pick(Object.keys(profiles));
    if(!Object.hasOwn(profiles,profile)) throw Error('Unknown profile');
    const style=profiles[profile];
    const p=preset?preflop({...preset,profile,model:currentModel}):presetFor(random,profile);
    const ip=sampler((a,b)=>ipWeight(p,a,b)),oop=sampler((a,b)=>bbWeight(p,profile,a,b));
    for(let attempt=0;attempt<512;attempt++){
      const hero=ip(random),bb=oop(random);
      if(bb.some(c=>hero.includes(c))) continue;
      const shuffled=deck.filter(c=>!hero.includes(c)&&!bb.includes(c));
      for(let i=0;i<5;i++){
        const j=i+Math.floor(random()*(shuffled.length-i));
        [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
      }
      const board=shuffled.slice(0,5);
      const f=playStreet(board.slice(0,3),hero,bb,style,undefined,random,p.base);
      if(!f || f.amount>=p.depth-p.invested) continue;
      const t=playStreet(board.slice(0,4),hero,bb,style,f.amount,random,p.base,f.move,p.threeBet);
      if(!t || p.depth-p.invested-f.amount-t.amount<betAmount(p.base+2*(f.amount+t.amount),sizes[0])) continue;
      const h=rank([...hero,...board]);
      if(h===rank(board)||category(h)===0)continue;
      const spot=build({...p,hero,board,profile,flop:f.amount,turn:t.amount,flopMove:f.move,turnMove:t.move},random);
      const {ev,equity}=solve(spot);
      if(Math.abs(ev)<=0.01 || equity<=0.04 || equity>=0.86) continue;
      // Do not grade a borderline decision as a clear error.
      if(robust(spot,ev)) return spot;
    }
    // Keep the requested position and stack even with a degenerate RNG.
    for(const hero of [[44,48],[48,49],[44,45],[42,28],[24,28],[44,28]]){
      if(!ipWeight(p,...hero))continue;
      const fallback=build({...p,hero,board:[33,38,29,40,18],profile,
        flop:0,turn:0,flopMove:'check',turnMove:'check',bet:betAmount(p.base,1/3)});
      const {ev}=solve(fallback);
      if(Math.abs(ev)>.01 && robust(fallback,ev)) return fallback;
    }
    throw Error('No stable fallback');
  }
  function sensitivity(input){
    if(!Number.isFinite(input.bet)) throw Error('Specify a fixed bet');
    const tests=scenarios(input);
    tests.splice(1,0,['base',1]);
    const cases=tests.map(t=>evaluate(input,t,true));
    return {cases,stable:cases.every(c=>c.ev*Math.sign(cases[1].ev)>.01)};
  }
  const leadProbability=input=>model(input).lead;
  // Historical logs often omit folded cards. Average over all legal BB holdings
  // with the model priors, without conditioning on selectively revealed BTN cards.
  function publicForecast(input){
    const {pot:modelPot,lead,mass,totalPrior}=model(input,true);
    return {lead,bySize:sizes.map((size,i)=>({size,amount:betAmount(modelPot,size),probability:mass[i]/totalPrior}))};
  }
  // Dedicated turn all-in lesson. No subsequent betting, no hidden river.
  // Weights are a training hypothesis, not a solver strategy.
  function turnAllIn(input){
    const {board,hero,profile,flop,flopMove}=input;
    check(board,4);check(hero,2);check([...board,...hero],6);
    const p=preflop(input),style=profiles[profile];
    const pot=p.base+2*flop,bet=p.depth-p.invested-flop;
    if(!Object.hasOwn(profiles,profile)||!validMove(flopMove,flop,p.base,false)||
       bet<=0||bet>2*pot) throw Error('Invalid turn all-in');
    const free=deck.filter(c=>!board.includes(c)&&!hero.includes(c));
    const heroRanks=free.map(c=>rank([...board,...hero,c]));
    const rivers=free.map(card=>({card,mass:0,units:0}));
    const hands=[],street=board.slice(0,3);
    const cache=new Int32Array(46**3);
    const variants=[[1,1],[.5,.5],[1.5,1.5],[1,.5],[1,1.5]];
    const totals=variants.map(()=>({weight:0,units:0}));
    let wins=0,ties=0;
    for(let i=0;i<45;i++) for(let j=i+1;j<46;j++){
      const a=free[i],b=free[j],cards=[a,b];
      const first=streetInfo(street,cards),now=streetInfo(board,cards);
      const prior=bbWeight(p,profile,a,b)*bbLikelihood(first,flopMove,style,false,undefined,p.threeBet,undefined,p.base,p.depth-p.invested,flop);
      const value=rank([...board,a,b]);
      const lead=leadChance(now,style,flopMove,p.threeBet);
      const made=now.monster?1:now.strong ? .72:now.connects ? .20:.012;
      const drawPart=now.improving?(now.d.flush||now.d.multiple ? .38:.17):0;
      const bluff=now.strong?0:.045*style.turn.air;
      const weights=variants.map(([air,semi])=>{
        const pressure=made+drawPart*semi+bluff*air;
        return prior*lead*pressure/(pressure+bet/pot);
      });
      const weight=weights[0];
      let win=0,tie=0;
      for(let k=0;k<46;k++){
        if(k===i||k===j)continue;
        // The same three cards form the same seven-card hand in any order.
        const key=k<i?(k*46+i)*46+j:k<j?(i*46+k)*46+j:(i*46+j)*46+k;
        const villain=cache[key]||(cache[key]=rank([...board,a,b,free[k]]));
        const outcome=Math.sign(heroRanks[k]-villain);
        if(outcome>0)win++;
        if(!outcome)tie++;
        rivers[k].mass+=weight;
        rivers[k].units+=weight*(1+outcome);
      }
      wins+=weight*win; ties+=weight*tie;
      weights.forEach((w,t)=>{totals[t].weight+=w;totals[t].units+=w*(2*win+tie);});
      hands.push({cards,value,weight,equity:(2*win+tie)/88});
    }
    const total=totals[0].weight,finalPot=pot+2*bet;
    for(const h of hands) h.weight/=total;
    hands.sort((a,b)=>a.value-b.value);
    const cases=totals.map(t=>t.units/(88*t.weight)*finalPot-bet);
    const equity=totals[0].units/(88*total),ev=cases[0];
    const solution={hands,equity,ev,threshold:bet/finalPot,win:wins/(44*total),tie:ties/(44*total),
      best:Math.abs(ev)<1e-10?'either':ev>0?'call':'fold',
      cases,stable:cases.every(x=>x*Math.sign(ev)>.01),
      rivers:rivers.map(r=>({card:r.card,probability:r.mass/(44*total),equity:r.units/(2*r.mass)}))};
    return {...p,board,hero,profile,flop,flopMove,pot,stack:bet,bet,solution};
  }
  // The standalone river and continuation tree use the same public policy.
  function madePair(value,boardRank){
    return category(value)<=2&&category(value)>category(boardRank);
  }
  function riverBluff(row,nuts,strength,blocker,style){
    if(nuts)return 0;
    const [a,b]=row.cards;
    return (1-row.equity)**3*style.river.bluff*missedFactor(row.second.d,category(row.value))*
      blocker(a,b,strength,row.weight);
  }
  const polarities=sizes.map(x=>(x-1/3)/(1.5-1/3));
  function riverOdds(out,equity,bluff,style,limit,thin=false,adjust=false,privatePair=false,threeQuarter=false){
    let sum=0,scaled=0;
    for(let i=0;i<limit;i++){
      const polar=threeQuarter&&i===2?(.75-1/3)/(1.5-1/3):polarities[i];
      const value=Math.max(.001,equity)**(thin?3+6*polar:4+10*polar)*(.65+polar);
      const thinBet=privatePair?(style.overplay||0)*equity*(1-equity)*(1-.8*polar):0;
      out[i]=(value*style.river.value+thinBet+bluff*(1-.45*polar))*(1+polar*(style.river.large-1));
      sum+=out[i];scaled+=out[i]*sizingFactors[i];
    }
    if(adjust&&scaled)for(let i=0;i<limit;i++)out[i]*=sizingFactors[i]*sum/scaled;
    return 1+sum;
  }
  // On a given board the highest hand may itself require one of BB's cards.
  // Test only higher ranks and skip impossible combinations.
  function unbeaten(rows,row){
    for(let i=rows.length-1;i>=0&&rows[i].value>row.value;i--){
      const r=rows[i];
      if(r.a!==row.a&&r.a!==row.b&&r.b!==row.a&&r.b!==row.b)return false;
    }
    return true;
  }
  // Response to the IP bet. q is equity versus the estimated betting range,
  // never versus the actual hero hand. Smooth the pot-odds boundary.
  function checkDefense(q,nuts,bluff,price,canRaise,style,out){
    const d=style.defense.river;
    const edge=(q-price)*d.checkCall;
    const call=nuts||q>=.5?1:q<=0?0:
      Math.max(0,Math.min(1,.5+3*(edge+price*(d.checkCall-1))));
    const value=q>.75?Math.min(.9,d.raise*.85*((q-.75)*4)**2):0;
    const light=!nuts&&q<price&&price>0?
      Math.min(.18,.06*d.raise*bluff*(1-q/price)):0;
    out.raise=canRaise?value+light:0;
    out.call=(1-out.raise)*call;
    out.light=canRaise?light:0;
    return out;
  }
  function riverBranches(pot,stack,style,scale,modern=true){
    const small=Math.min(stack,betAmount(pot,.5));
    const amounts=sizes.map(x=>betAmount(pot,x)).filter(x=>x<=stack);
    if(stack>0&&!amounts.length)amounts.push(stack);
    const bets=amounts.map(amount=>({amount,mass:0,call:0}));
    const odds=new Float64Array(5);
    const to=Math.min(stack,betAmount(small,3)),price=small/(pot+2*small),def={};
    let check=0,behind=0,stab=0,raised=0,called=0,light=0,back=0;
    function add(weight,equity,share,bluff,prepared,strength=equity,pair=false){
      const rates=prepared?.rates??odds;
      const checked=weight/(prepared?.norm?prepared.norm[bets.length]:riverOdds(odds,equity,scale*bluff,style,bets.length,false,false,pair));
      check+=checked;
      behind+=checked*share*pot;
      if(modern&&small>0){
        checkDefense(prepared?.vsBet??equity,prepared?.nuts??false,bluff*scale,price,to>small,style,def);
        const rr=checked*def.raise;
        raised+=rr;
        light+=checked*def.light;
        called+=checked*def.call;
        back+=rr*(share*(pot+2*to)-to);
        stab+=checked*((1-def.raise-def.call)*pot+def.call*(share*(pot+2*small)-small));
      }else{
        const call=small===0?1:prepared?prepared.callRate:Math.min(.99,style.defense.river.checkCall*strength**1.7);
        stab+=checked*((1-call)*pot+call*(share*(pot+2*small)-small));
      }
      for(let i=0;i<bets.length;i++){
        const w=checked*rates[i],b=bets[i];
        b.mass+=w;
        b.call+=w*(share*(pot+2*b.amount)-b.amount);
      }
    }
    function finish(mass){
      // Resolve once for the observed raise, after pooling value and bluffs.
      const fold=-small*raised;
      const betValue=stab+Math.max(fold,back);
      const value=Math.max(behind,betValue)+bets.reduce((v,b)=>v+Math.max(0,b.call),0);
      return {value,check:check/mass,afterCheck:betValue>behind?'bet':'check',size:small,
        defense:modern&&check&&small?{call:called/check,raise:raised/check,
          fold:Math.max(0,(check-called-raised)/check),bluff:light/check,to,
          action:raised?(back>=fold?'call':'fold'):null}:null,
        bets:bets.map(b=>({amount:b.amount,probability:b.mass/mass,action:b.call>0?'call':'fold'}))};
    }
    return {add,finish};
  }
  function publicPolicy(rows,field,style,modern){
    for(const row of rows)row.weight=row[field];
    equities(rows);
    const block=removal(rows);
    for(let i=0,j;i<rows.length;i=j){
      j=i+1;
      while(j<rows.length&&rows[j].value===rows[i].value)j++;
      const strength=(i+j)/(2*rows.length);
      for(let k=i;k<j;k++){
        const row=rows[k];
        row.bluff=riverBluff(row,j===rows.length,strength,block,style);
        if(modern){
          row.nuts=unbeaten(rows,row);
          row.showEq=row.equity;
          // Polar IP betting prior. Strong hands bet for value, some weak
          // holdings bluff, medium hands more often take the showdown.
          row.weight*=.08+.84*strength**4+.24*(1-strength)**3;
        }
        if(row.rates&&row.hand){
          riverOdds(row.rates,row.equity,row.bluff,style,5,false,false,row.pair);
          row.norm[0]=1;
          for(let n=0;n<5;n++)row.norm[n+1]=row.norm[n]+row.rates[n];
          if(!modern)row.callRate=Math.min(.99,style.defense.river.checkCall*strength**1.7);
        }
      }
    }
    if(modern){
      equities(rows);
      for(const row of rows){
        row.vsBet=row.equity;
        row.equity=row.showEq;
      }
    }
  }
  const earlySizes=[1/3,.5,2/3,1];
  function sizingWeight(info,pot,stack,amount){
    const weights=info.strong?[1,2,3,4]:info.improving?[2,3,3,2]:info.connects?[4,3,2,1]:[3,2,2,3];
    if(amount===betAmount(pot,.75)){
      // Interpolate the likelihood between 2/3 and pot.
      weights[2]=.75*weights[2]+.25*weights[3];
      amount=betAmount(pot,2/3);
    }
    let sum=0,chosen=0;
    for(let i=0;i<weights.length;i++){
      const n=betAmount(pot,earlySizes[i]);
      if(n>=stack)continue;
      sum+=weights[i];
      if(n===amount)chosen=weights[i];
    }
    return chosen/sum;
  }
  // The same observed re-raise must get one decision across the entire range.
  function raisePlan(s,result,factor=1,batch=false,aggression=1){
    const {stack,bet,pot,profile,board}=s;
    if(stack<=bet)return null;
    const to=Math.min(stack,betAmount(bet,3)),price=(to-bet)/(pot+2*to);
    const river=board.length===5,street=river?'river':board.length===3?'flop':'turn';
    const style=profiles[profile],defense=style.defense[street];
    const back=river?Math.min(stack,betAmount(to,3)):stack;
    const leverage=(back-to)/(pot+2*to);
    const publicHands=river?new Map(s.range.map(h=>[h.cards.join(),h])):null;
    const calls=new Map(),won=pot+bet;
    // Variants share public cards, never a hidden-hand-dependent hero decision.
    const scenarios=[[1,1,1],[.5,1,1],[2,1,1],[1,.5,1],[1,1.5,1],[1,1,.5],[1,1,2]];
    let betterFolds=0,example=null;
    const stats=scenarios.slice(0,batch?7:1).map(()=>({sum:0,call:0,share:0,back:0,backShare:0}));
    for(const h of result.hands){
      let base,weak=false,value,bluff;
      if(river){
        const {equity:q,nuts}=publicHands.get(h.cards.join());
        base=nuts?1:1/(1+Math.exp(14*(.74-q)));
        value=nuts ? .82:.4*q**15;
        bluff=nuts?0:.025*(1-q)**3;
      }else{
        const t=streetInfo(board,h.cards);
        weak=!t.strong&&!t.connects;
        base=t.monster?1:t.strong ? .91:t.improving?(street==='flop' ? .68:.43):t.connects ? .34:.025;
        value=t.monster ? .70:t.strong ? .23:t.connects ? .012:0;
        bluff=t.strong?0:t.improving?(street==='flop' ? .11:.055):weak ? .006:0;
      }
      const odds=base*defense.call*factor*Math.exp(8*(.22-price));
      const smooth=odds/(1-base+odds);
      const pressure=to===stack?0:aggression*defense.raise*(value+bluff*style.river.bluff)/
        (1+Math.max(0,leverage-1)**2);
      const equity=river?(1+h.outcome)/2:h.equity;
      const weights=[];
      for(let i=0;i<stats.length;i++){
        const [c,a,r]=scenarios[i],v=stats[i],w=h.weight*(weak?a:1);
        const rr=pressure*r/(1+pressure*r);
        const call=(1-rr)*smooth*responseScale(smooth,c);
        if(i===0&&river&&h.outcome<0){
          const chance=Math.max(0,1-rr-call),mass=chance*h.weight;
          betterFolds+=mass;
          if(mass>0&&chance>=.5&&(!example||mass>example.mass))example={cards:h.cards, mass};
        }
        weights.push(call);
        v.sum+=w;v.call+=w*call;v.share+=w*call*equity;
        v.back+=w*rr;v.backShare+=w*rr*equity;
      }
      calls.set(h.cards.join(),weights);
    }
    const cont=river||to===stack?null:(street==='flop'?flopBet:turnBet)(s,{to,calls,batch}).solution;
    function evaluateBranch(v,i){
      const call=v.call/v.sum,rr=v.back/v.sum,fold=Math.max(0,1-call-rr);
      const equity=v.share/v.call;
      const called=cont?(i?cont.adjusted[i-1].ev:cont.ev):equity*(pot+2*to)-to;
      const backEquity=v.back?v.backShare/v.back:0;
      const callEV=backEquity*(pot+2*back)-back;
      const response=Math.max(-to,callEV);
      const nonFold=(call*called+rr*response)/(call+rr);
      return {to,fold,call,equity,called,nonFold,ev:fold*won+call*called+rr*response,
        breakEven:nonFold<0?-nonFold/(won-nonFold):0,
        reraise:rr?{to:back,probability:rr,equity:backEquity,callEV,foldEV:-to,
          action:callEV>=-to?'call':'fold',ev:response}:null};
    }
    const plans=stats.map(evaluateBranch),plan=plans[0];
    if(river){
      plan.betterFolds=betterFolds/stats[0].sum;
      plan.foldExample=example?.cards??null;
    }
    if(batch){
      plan.stress=[plans[1].ev,plans[2].ev];
      plan.reStress=plan.reraise?[plans[5].ev,plans[6].ev]:[];
      if(!river)plan.rangeStress=[plans[3].ev,plans[4].ev];
      if(street==='turn')for(const i of [6,7])
        plan.rangeStress.push(cont?plan.ev+plan.call*(cont.adjusted[i].ev-plan.called):plan.ev);
    }
    return plan;
  }
  // Multiplier on call odds, applied per hand before normalizing the new range.
  function responseScale(call,factor){return factor/(1+(factor-1)*call)}
  function turnBet(input,raise){
    const {board,hero,profile,flop,flopMove,bet}=input;
    check(board,4);check(hero,2);check([...board,...hero],6);
    const p=preflop(input),style=profiles[profile],pot=p.base+2*flop,stack=p.depth-p.invested-flop;
    if(!Object.hasOwn(profiles,profile)||!validMove(flopMove,flop,p.base,false)||
       ![...earlySizes,.75].some(x=>betAmount(pot,x)===bet)||bet>=stack) throw Error('Invalid turn bet');
    const paid=raise?.to??bet,after=pot+2*paid,remaining=stack-paid;
    const free=deck.filter(c=>!board.includes(c)),first=board.slice(0,3);
    const rows=[],hands=[],rivers=[],cache=new Int32Array(52**3);
    const variants=raise?(raise.batch?[[1,1],[1,1],[1,1],[.5,1],[1.5,1],[1,1],[1,1],[1,.5],[1,1.5]]:[[1,1]]):[[1,1],[.5,1],[1.5,1],[1,.5],[1,1.5]];
    const totals=variants.map(()=>({weight:0,value:0}));
    for(let i=0;i<free.length;i++)for(let j=i+1;j<free.length;j++){
      const a=free[i],b=free[j],cards=[a,b],row={a,b,cards};
      rows.push(row);
      const f=streetInfo(first,cards),t=streetInfo(board,cards);
      row.second=t;
      row.ip=ipWeight(p,a,b)*btnLikelihood(f,flopMove,flop,undefined,p.base)*
        (raise?continueBTN(t,true):continueBTN(t,false));
      if(hero.includes(a)||hero.includes(b))continue;
      const prior=bbWeight(p,profile,a,b)*
        bbLikelihood(f,flopMove,style,false,undefined,p.threeBet,undefined,p.base,p.depth-p.invested,flop)*
        bbLikelihood(t,'lead',style,false,flopMove,p.threeBet,undefined,pot,stack,bet);
      const responses=raise?.calls.get(cards.join());
      row.weights=variants.map(([scale],v)=>{
        const w=prior*(responses?.[v]??responses?.[0]??1)*(t.strong||t.connects?1:scale);
        totals[v].weight+=w;
        return w;
      });

      row.hand={cards,weight:row.weights[0],value:rank([...board,a,b]),equity:0};
      hands.push(row.hand);
    }
    let win=0,tie=0;
    for(const card of free){
      if(hero.includes(card))continue;
      const h=rank([...board,...hero,card]),legal=[],boardRank=rank([...board,card]);
      for(const row of rows){
        const {a,b}=row;
        if(a===card||b===card)continue;
        const key=card<a?(card*52+a)*52+b:card<b?(a*52+card)*52+b:(a*52+b)*52+card;
        row.value=row.rank=cache[key]||(cache[key]=rank([...board,a,b,card]));
        legal.push(row);
      }
      legal.sort((a,b)=>a.rank-b.rank);
      publicPolicy(legal,"ip",style,p.model===currentModel);
      const branches=variants.map(([,scale])=>riverBranches(after,remaining,style,scale,p.model===currentModel));
      let mass=0,units=0;
      for(let i=0,j;i<legal.length;i=j){
        j=i+1;
        while(j<legal.length&&legal[j].rank===legal[i].rank)j++;
        const strength=(i+j)/(2*legal.length);
        for(let k=i;k<j;k++){
          const r=legal[k];
          if(!r.hand)continue;
          const share=(1+Math.sign(h-r.rank))/2,w=r.weights[0];
          r.hand.equity+=share/44;
          mass+=w;units+=share*w;
          if(share===1)win+=w;
          if(share===.5)tie+=w;
          for(let v=0;v<branches.length;v++)
            branches[v].add(r.weights[v],r.equity,share,r.bluff,p.model===currentModel?r:null,strength,madePair(r.rank,boardRank));
        }
      }
      branches.forEach((b,v)=>{
        const plan=b.finish(mass);
        totals[v].value+=plan.value;
        if(!v)rivers.push({card,probability:mass/(44*totals[0].weight),equity:units/mass,
          ev:plan.value/mass-paid,check:plan.check,afterCheck:plan.afterCheck,size:plan.size,bets:plan.bets,...(plan.defense?{defense:plan.defense}:{})});
      });
    }
    const total=totals[0].weight;
    for(const h of hands)h.weight/=total;
    hands.sort((a,b)=>a.value-b.value);
    const cases=totals.map(t=>t.value/(44*t.weight)-paid),ev=cases[0];
    const equity=(win+tie/2)/(44*total);
    const solution={hands,rivers,equity,win:win/(44*total),tie:tie/(44*total),threshold:bet/after,
      ev,best:Math.abs(ev)<1e-10?'either':ev>0?'call':'fold',cases,stable:cases.every(x=>x*Math.sign(ev)>.01)};
    if(raise?.batch)solution.adjusted=cases.slice(1).map((ev,i)=>({ev,ratio:totals[i+1].weight/total}));
    return {...p,board,hero,profile,flop,flopMove,pot,stack,bet,solution};
  }
  function generateTurn(random=Math.random,selected,ordinary=false){
    const pick=a=>a[Math.floor(random()*a.length)];
    const profile=selected??pick(Object.keys(profiles)),style=profiles[profile];
    if(!Object.hasOwn(profiles,profile)) throw Error('Unknown profile');
    for(let attempt=0;attempt<80;attempt++){
      const p=presetFor(random,profile,!ordinary);
      const ip=sampler((a,b)=>ipWeight(p,a,b)),oop=sampler((a,b)=>bbWeight(p,profile,a,b));
      for(let trial=0;trial<30;trial++){
        const hero=ip(random),bb=oop(random);
        if(hero.some(c=>bb.includes(c)))continue;
        const pool=deck.filter(c=>!hero.includes(c)&&!bb.includes(c));
        const board=Array.from({length:4},()=>pool.splice(Math.floor(random()*pool.length),1)[0]);
        const f=playStreet(board.slice(0,3),hero,bb,style,undefined,random,p.base);
        if(!f)continue;
        const spr=(p.depth-p.invested-f.amount)/(p.base+2*f.amount);
        if(ordinary){
          const size=pick(earlySizes);
          if(betAmount(p.base+2*f.amount,size)>=p.depth-p.invested-f.amount)continue;
          // Include missed hands so a raise can be a bluff.
          const s=turnBet({...p,profile,hero,board,flop:f.amount,flopMove:f.move,bet:betAmount(p.base+2*f.amount,size)});
          const r=s.solution;
          if(r.stable&&r.equity>.07&&r.equity<.87&&Math.abs(r.ev)>.015*s.pot)return s;
          break;
        }
        if(spr<.25||spr>2)continue;
        const s=turnAllIn({...p,profile,hero,board,flop:f.amount,flopMove:f.move});
        const r=s.solution;
        if(r.stable&&r.equity>.07&&r.equity<.87&&Math.abs(r.equity-r.threshold)>.015)return s;
        break;
      }
    }
    if(ordinary)return turnBet({profile,board:[0,4,8,47],hero:[44,48],depth:100,flop:3,flopMove:'call',bet:6});
    return turnAllIn({profile,board:[0,4,8,47],hero:[44,48],depth:50,threeBet:true,flop:10.5,flopMove:'call'});
  }
  function flopBet(input,raise,preview){
    const {board,hero,profile,bet}=input;
    check(board,3);check(hero,2);check([...board,...hero],5);
    const p=preflop(input),style=profiles[profile],pot=p.base,stack=p.depth-p.invested;
    if(!Object.hasOwn(profiles,profile)||![...earlySizes,.75].some(x=>betAmount(pot,x)===bet)||bet>=stack)throw Error('Invalid flop');
    const paid=raise?.to??bet,bank=pot+2*paid,left=stack-paid,size=Math.min(bank/2,left);
    const free=deck.filter(c=>!board.includes(c)),live=free.filter(c=>!hero.includes(c));
    const rows=[],hands=[],turns=[];
    const scales=raise?(raise.batch?[1,1,1,.5,1.5,1,1]:[1]):[1,.5,1.5];
    const totals=scales.map(()=>({weight:0,value:0}));
    const amounts=earlySizes.map(x=>betAmount(bank,x)).filter(x=>x<left);
    if(!amounts.length)amounts.push(left);
    let total=0,win=0,tie=0;
    for(const a of free)for(const b of free)if(a<b){
      const cards=[a,b],row={a,b,cards,rank:0};
      rows.push(row);
      const info=streetInfo(board,cards);
      row.ip=ipWeight(p,a,b)*continueBTN(info,!!raise);
      if(hero.includes(a)||hero.includes(b))continue;
      const weight=bbWeight(p,profile,a,b)*bbLikelihood(info,'lead',style,false,undefined,p.threeBet,undefined,pot,stack,bet);
      const responses=raise?.calls.get(cards.join());
      row.rates=new Float64Array(5);
      row.norm=new Float64Array(6);
      row.weights=scales.map((scale,i)=>{
        const w=weight*(responses?.[i]??1)*(info.strong||info.connects?1:scale);
        totals[i].weight+=w;
        return w;
      });
      total+=row.weights[0];
      row.hand={cards,weight:row.weights[0],value:rank([...board,a,b]),equity:0};
      hands.push(row.hand);
    }
    if(preview)preview({pending:true,spot:{...input,pot,stack},solution:{
      raise:{to:Math.min(stack,betAmount(bet,3))},
      hands:hands.map(h=>({...h,weight:h.weight/total})).sort((a,b)=>a.value-b.value)}});
    // Same four extra cards give the same showdown rank in any order.
    const cache=new Int32Array(270725);
    function showdown(a,b,c,d){
      if(a>c)[a,c]=[c,a];
      if(b>d)[b,d]=[d,b];
      if(b>c)[b,c]=[c,b];
      const key=a+b*(b-1)/2+c*(c-1)*(c-2)/6+d*(d-1)*(d-2)*(d-3)/24;
      return cache[key]||(cache[key]=rank([...board,a,b,c,d]));
    }
    for(const card of live){
      const turn=[...board,card],possible=rows.filter(r=>r.a!==card&&r.b!==card);
      const lines=scales.map(()=>({mass:0,behind:0,called:0,fold:0,call:0,check:0,
        leads:amounts.map(amount=>({amount,mass:0,value:0}))}));
      let units=0;
      for(const r of possible){
        const info=r.second=streetInfo(turn,r.cards);
        r.pass=r.ip*btnLikelihood(info,'check',0,paid,p.base);
        r.attack=r.ip*btnLikelihood(info,'call',size,paid,p.base);
        r.defend=r.ip*continueBTN(info,false);
        if(!r.hand)continue;
        const resp=response(info,style,false,'lead');
        const lead=leadChance(info,style,'lead',p.threeBet);
        r.check=1-lead;
        r.call=r.check*resp.call/(1-resp.raise);
        r.leads=amounts.map(amount=>lead*(amount===left?1:sizingWeight(info,bank,left,amount)));
        lines.forEach((line,i)=>{
          const w=r.weights[i];
          line.mass+=w;line.check+=w*r.check;
          line.call+=w*r.call;line.fold+=w*(r.check-r.call);
          line.leads.forEach((b,k)=>b.mass+=w*r.leads[k]);
        });
      }
      for(const river of live)if(river!==card){
        const h=rank([...turn,river,...hero]),legal=[],boardRank=rank([...turn,river]);
        for(const r of possible)if(r.a!==river&&r.b!==river){
          r.value=r.rank=showdown(r.a,r.b,Math.min(card,river),Math.max(card,river));
          r.pair=madePair(r.rank,boardRank);
          legal.push(r);
        }
        legal.sort((a,b)=>a.rank-b.rank);
        for(const line of lines){
          line.pass=riverBranches(bank,left,style,1,p.model===currentModel);
          line.attack=riverBranches(bank+2*size,left-size,style,1,p.model===currentModel);
          for(const b of line.leads)b.branch=riverBranches(bank+2*b.amount,left-b.amount,style,1,p.model===currentModel);
        }
        publicPolicy(legal,'pass',style,p.model===currentModel);
        for(const r of legal)if(r.hand){
          const share=r.share=(1+Math.sign(h-r.rank))/2,w=r.hand.weight;
          r.hand.equity+=share/(45*44);
          units+=share*w;
          if(share===1)win+=w;
          if(share===.5)tie+=w;
          for(let i=0;i<lines.length;i++)lines[i].pass.add(r.weights[i]*r.check,r.equity,share,r.bluff,r);
        }
        publicPolicy(legal,'attack',style,p.model===currentModel);
        for(const r of legal)if(r.hand)for(let i=0;i<lines.length;i++)
          lines[i].attack.add(r.weights[i]*r.call,r.equity,r.share,r.bluff,r);
        publicPolicy(legal,'defend',style,p.model===currentModel);
        for(const r of legal)if(r.hand)for(let i=0;i<lines.length;i++){
          const bets=lines[i].leads;
          for(let k=0;k<bets.length;k++)
            bets[k].branch.add(r.weights[i]*r.leads[k],r.equity,r.share,r.bluff,r);
        }
        for(const line of lines){
          line.behind+=line.pass.finish(1).value;
          line.called+=line.attack.finish(1).value;
          for(const b of line.leads)b.value+=b.branch.finish(1).value;
        }
      }
      // Sum all rivers before deciding on a turn action, separately for each observable size.
      lines.forEach(({mass,behind,called,fold,call,check,leads},i)=>{
        const stab=bank*fold+called/44-size*call;
        let value=Math.max(behind/44,stab);
        const bets=leads.map(b=>{
          const defend=b.value/44-b.amount*b.mass;
          value+=Math.max(0,defend);
          return {amount:b.amount,probability:b.mass/mass,action:defend>0?'call':'fold'};
        });
        totals[i].value+=value;
        if(!i)turns.push({card,probability:mass/(45*total),equity:units/(44*mass),
          ev:value/mass-paid,check:check/mass,afterCheck:stab>behind/44?'bet':'check',size,bets});
      });
    }
    for(const h of hands)h.weight/=total;
    hands.sort((a,b)=>a.value-b.value);
    win/=total*45*44;tie/=total*45*44;
    const ev=turns.reduce((sum,t)=>sum+t.probability*t.ev,0);
    return {...p,board,hero,profile,flop:null,flopMove:null,pot,stack,bet,
      solution:{hands,turns,cases:totals.map(t=>t.value/(45*t.weight)-paid),adjusted:totals.slice(1).map(t=>({ratio:t.weight/total,ev:t.value/(45*t.weight)-paid})),equity:win+tie/2,win,tie,threshold:bet/bank,ev,
        best:Math.abs(ev)<1e-10?'either':ev>0?'call':'fold'}};
  }
  function generateFlop(random=Math.random,selected,preview){
    const pick=a=>a[Math.floor(random()*a.length)],profile=selected??pick(Object.keys(profiles));
    if(!Object.hasOwn(profiles,profile))throw Error('Unknown profile');
    const p=presetFor(random,profile);
    const ip=sampler((a,b)=>ipWeight(p,a,b)),oop=sampler((a,b)=>bbWeight(p,profile,a,b));
    for(let i=0;i<500;i++){
      const hero=ip(random),bb=oop(random);
      if(hero.some(c=>bb.includes(c)))continue;
      const pool=deck.filter(c=>!hero.includes(c)&&!bb.includes(c));
      const board=Array.from({length:3},()=>pool.splice(Math.floor(random()*pool.length),1)[0]);
      if(random()<leadChance(streetInfo(board,bb),profiles[profile]))
        return flopBet({...p,profile,hero,board,bet:betAmount(p.base,pick(earlySizes.filter(x=>betAmount(p.base,x)<p.depth-p.invested)))},null,preview);
    }
    return flopBet({...p,profile,board:[0,5,39],hero:[44,48],bet:betAmount(p.base,1/3)},null,preview);
  }
  const testHooks=typeof module==="undefined"?{}:{test:{checkDefense,unbeaten,riverBranches,streetInfo,leadChance,profiles,draw,missedFactor,removal,historyRows,btnAction,playStreet,bbLikelihood,response,preflop,ipWeight,bbWeight}};
  return {...testHooks,currentModel,priorRiver,staticModel,previousModel,legacyModel,raisePlan,flopBet,generateFlop,turnBet,generateTurnBet:(random,selected)=>generateTurn(random,selected,true),turnAllIn,generateTurn,notes,describe,publicForecast,face,rank,solve,generate,build,label,sensitivity,leadProbability};
})();
if(typeof module!=='undefined') module.exports=River;

