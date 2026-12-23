// Card ids: rank * 4 + suit. Higher scores win, including all kickers.
const River = (() => {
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
      if(seen.has(key)||!Number.isFinite(weight)||weight<=0) throw Error('Invalid range');
      seen.add(key);
      const value=rank([...board,...cards]);
      const outcome=Math.sign(h-value);
      total+=weight;
      units+=(1+outcome)*weight; // win 2, split 1, loss 0
      return {cards,weight,outcome,value};
    });
    const finalPot=pot+2*bet;
    const ev=(units*finalPot-2*bet*total)/(2*total);
    return {hands,equity:units/(2*total),threshold:bet/finalPot,ev,
      best:Math.abs(ev)<1e-10?'either':ev>0?'call':'fold'};
  }
  // Illustrative conditional likelihoods, not fitted population data.
  const profiles={'Осторожный':0.25,'Регуляр':0.7,'Агрессивный':1.3,'Маньяк':2.5};
  // Relative BB flat-call weights vs BTN 3 BB. These class splits are
  // hypotheses, not frequencies inferred from selectively shown cards.
  // Columns: QQ+/AK, other pairs, suited, broadway, Ax, connected, rest.
  const calls={
    'Осторожный':[.20,.60,.25,.40,.10,.06,.015],
    'Регуляр':[.14,.55,.42,.46,.21,.13,.035],
    'Агрессивный':[.09,.46,.48,.41,.26,.21,.07],
    'Маньяк':[.07,.42,.60,.52,.45,.38,.20]
  };
  function callWeight(profile,a,b){
    const hi=b>>2,lo=a>>2;
    const premium=(hi===lo && hi>=10)||(hi===12 && lo>=11);
    const group=premium?0:hi===lo?1:a%4===b%4?2:lo>=8?3:hi===12?4:hi-lo<=2?5:6;
    return calls[profile][group];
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
  // Illustrative BTN policy. Only cards visible at the time of each action.
  function openBTN(a,b){
    const hi=b>>2,lo=a>>2;
    if(hi===lo || hi===12 || lo>=8) return .98;
    if(a%4===b%4) return hi>=10 || hi-lo<=3 ? .90 : .52;
    return hi>=10 || (hi>=7 && hi-lo<=2) ? .65 : .11;
  }
  function streetInfo(street,cards){
    const made=category(rank([...street,...cards]));
    const d=draw(street,cards);
    const improving=made<4 && (d.flush||d.straight);
    const pair=(cards[0]>>2)===(cards[1]>>2);
    const connects=pair||street.some(c=>cards.some(x=>(x>>2)===(c>>2)));
    const strong=made>=2 && (connects||made>=4);
    return {strong,connects,improving,d};
  }
  function btnAction(info,amount,previousBet){
    const {strong,connects,improving}=info;
    const bet=strong ? .78 : improving ? .61 : connects ? .46 : previousBet ? .26 : .33;
    if(!amount) return 1-bet;
    // Flop has one supported size. On turn split betting mass between half and pot.
    if(previousBet===undefined) return bet;
    const full=strong ? .54 : improving ? .39 : connects ? .18 : .31;
    return bet*(amount===6+2*previousBet ? full : 1-full);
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
  function historyRows(board,flop,turn){
    const free=deck.filter(c=>!board.includes(c)), rows=[];
    const f=board.slice(0,3),t=board.slice(0,4);
    for(let i=0;i<free.length;i++) for(let j=i+1;j<free.length;j++){
      const a=free[i],b=free[j],cards=[a,b];
      const first=streetInfo(f,cards),second=streetInfo(t,cards);
      const weight=openBTN(a,b)*btnAction(first,flop)*btnAction(second,turn,flop);
      rows.push({cards,value:rank([...board,...cards]),weight,first,second});
    }
    rows.sort((a,b)=>a.value-b.value);
    equities(rows);
    return rows;
  }
  // Reuse public calculations for the three bluff scenarios of one task.
  let lastKey,lastRows;
  function publicRows(board,flop,turn){
    const key=[...board,flop,turn].join(',');
    if(key!==lastKey){
      lastRows=historyRows(board,flop,turn);
      lastKey=key;
    }
    return lastRows;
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
  // BTN opens to 3, BB calls. Each street BB checks, then calls or sees a check back.
  function model({hero,board,profile,flop,turn,bluffScale=1},publicOnly=false){
    check(board,5);
    if(publicOnly) hero=[];
    else {check(hero,2);check([...hero,...board],7);}
    if(!Number.isFinite(bluffScale)||bluffScale<0||bluffScale>10) throw Error("Invalid bluff scale");
    const aggression=profiles[profile];
    if(!Object.hasOwn(profiles,profile) || ![0,3].includes(flop)||![0,3+flop,6+2*flop].includes(turn)) throw Error('Invalid line');
    const pot=6+2*(flop+turn);
    const rows=publicRows(board,flop,turn);
    const blocker=removal(rows);
    let totalPrior=0;
    const range=[], mass=sizes.map(()=>0);
    for(let start=0,end;start<rows.length;start=end){
      end=start+1;
      while(end<rows.length && rows[end].value===rows[start].value)end++;
      const strength=(start+end)/(2*rows.length);
      for(let k=start;k<end;k++){
        const {cards}=rows[k], [a,b]=cards;
        if(hero.includes(a)||hero.includes(b))continue;
        const {first,second,weight,equity}=rows[k];
        let prior=callWeight(profile,a,b);
        for(const [info,amount] of [[first,flop],[second,turn]]){
          const {strong,connects,improving}=info;
          prior*=strong?0.75:0.95;
          if(amount){
            const full=info===second && amount===6+2*flop;
            prior*=strong ? .70 : connects ? (full ? .52 : .76) :
              improving ? (full ? .32 : .58) : (full ? .012 : .035)*aggression;
          }
        }
        totalPrior+=prior;
        const made=category(rows[k].value);
        const bluffBase=rows[k].value===rows.at(-1).value ? 0 :
          Math.pow(1-equity,3)*aggression*missedFactor(second.d,made)*blocker(a,b,strength,weight);
        // Relative likelihoods for each bet versus checking (weight 1).
        const odds=sizes.map(size=>{
          const polar=(size-1/3)/(1.5-1/3);
          const value=Math.pow(Math.max(.001,equity),4+10*polar)*(0.65+polar);
          const bluff=bluffBase*(1-0.45*polar);
          return value+bluff*bluffScale;
        });
        const sum=odds.reduce((a,b)=>a+b,0);
        const norm=1+sum;
        if(!flop && !turn){
          const adjusted=odds.reduce((acc,x,i)=>acc+x*sizingFactors[i],0);
          for(let i=0;i<odds.length;i++) odds[i]*=sizingFactors[i]*sum/adjusted;
        }
        const weights=odds.map((x,i)=>{
          const w=prior*x/norm;
          mass[i]+=w;
          return w;
        });
        range.push({cards,weights});
      }
    }
    return {pot,mass,range,totalPrior,lead:mass.reduce((sum,m)=>sum+m,0)/totalPrior};
  }
  function build(input,random=Math.random){
    const {pot,mass,range}=model(input);
    let i=sizes.findIndex(s=>Math.abs(pot*s-input.bet)<1e-8);
    if(input.bet===undefined){
      let ticket=random()*mass.reduce((a,b)=>a+b,0);
      i=mass.findIndex(m=>(ticket-=m)<=0);
    }
    if(i<0) throw Error('Unsupported sizing');
    return {...input,pot,bet:pot*sizes[i],range:range.map(({cards,weights})=>({cards:cards.slice(),weight:weights[i]/mass[i]}))};
  }
  function robust(spot,ev){
    return [0.5,1.5].every(bluffScale=>{
      const alternative=solve(build({...spot,bluffScale})).ev;
      return alternative*Math.sign(ev)>0.01;
    });
  }
  function generate(random=Math.random){
    const pick=a=>a[Math.floor(random()*a.length)];
    for(let attempt=0;attempt<80;attempt++){
      const shuffled=deck.slice();
      for(let i=0;i<5;i++){
        const j=i+Math.floor(random()*(52-i));
        [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
      }
      const board=shuffled.slice(0,5);
      const flop=pick([0,3]),turn=pick([0,3+flop,6+2*flop]);
      const rows=publicRows(board,flop,turn);
      let ticket=random()*rows.reduce((sum,r)=>sum+r.weight,0);
      const selected=rows.find(r=>(ticket-=r.weight)<=0) || rows.at(-1);
      const hero=selected.cards.slice(),h=selected.value;
      if(h===rank(board)||category(h)===0)continue;
      const spot=build({hero,board,flop,turn,profile:pick(Object.keys(profiles))},random);
      const {ev,equity}=solve(spot);
      if(Math.abs(ev)<=0.01 || equity<=0.04 || equity>=0.86) continue;
      // Do not grade a borderline decision as a clear error.
      if(robust(spot,ev)) return spot;
    }
    return build({hero:[42,28],board:[33,38,29,40,18],profile:'Маньяк',flop:3,turn:12,bet:12});
  }
  // Hold the observed bet fixed across all three hypothetical policies.
  function sensitivity(input){
    if(!Number.isFinite(input.bet)) throw Error('Specify a fixed bet');
    const cases=[0.5,1,1.5].map(bluffScale=>{
      const {ev,best,equity}=solve(build({...input,bluffScale}));
      return {bluffScale,ev,best,equity};
    });
    return {cases,stable:cases.every(c=>c.best===cases[1].best)};
  }
  const leadProbability=input=>model(input).lead;
  // Historical logs often omit folded cards. Average over all legal BB holdings
  // with the model priors, without conditioning on selectively revealed BTN cards.
  function publicForecast(input){
    const {lead,mass,totalPrior}=model(input,true);
    return {lead,bySize:sizes.map((size,i)=>({size,probability:mass[i]/totalPrior}))};
  }
  const testHooks=typeof module==="undefined"?{}:{test:{draw,missedFactor,removal,historyRows,btnAction}};
  return {...testHooks,publicForecast,face,rank,solve,generate,build,label,sensitivity,leadProbability};
})();
if(typeof module!=='undefined') module.exports=River;

