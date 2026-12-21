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
    check(cards,7);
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
      const outcome=Math.sign(h-rank([...board,...cards]));
      total+=weight;
      units+=(1+outcome)*weight; // win 2, split 1, loss 0
      return {cards,weight,outcome};
    });
    const finalPot=pot+2*bet;
    const ev=(units*finalPot-2*bet*total)/(2*total);
    return {hands,equity:units/(2*total),threshold:bet/finalPot,ev,
      best:Math.abs(ev)<1e-10?'either':ev>0?'call':'fold'};
  }
  // Conditional weights after the river bet, not population statistics.
  const profiles=[['Осторожный',1,5],['Регуляр',1,2],['Агрессивный',1,1],['Маньяк',2,1]];
  function generate(random=Math.random) {
    const pick=a=>a[Math.floor(random()*a.length)];
    function shuffle(a) {
      for(let i=a.length-1;i>0;i--) {
        const j=Math.floor(random()*(i+1));
        [a[i],a[j]]=[a[j],a[i]];
      }
      return a;
    }
    for(let attempt=0;attempt<100;attempt++) {
      const [s,t,u]=shuffle([0,1,2,3]);
      const rs=shuffle(Array.from({length:13},(_,i)=>i)).slice(0,5);
      const high=Math.max(...rs);
      if(high<8) continue;
      const board=rs.map((r,i)=>4*r+[s,t,s,u,t][i]);
      const free=deck.filter(c=>!board.includes(c));
      const of=r=>free.filter(c=>(c>>2)===r);
      const spare=rs.filter(r=>r!==high);
      const kind=pick(high<12?['top','two','over']:['top','two']);
      const kicker=pick(free.filter(c=>!rs.includes(c>>2)&&(c>>2)>=6));
      const hero=kind==='over'?shuffle(of(high+1)).slice(0,2):
        [pick(of(high)),kind==='two'?pick(of(pick(spare))):kicker];
      const available=free.filter(c=>!hero.includes(c));
      const h=rank([...hero,...board]);
      if(Math.floor(h/15**5)!==(kind==='two'?2:1)) continue;
      // Value candidates: sets and two pairs. Bluffs: missed flop flush draws.
      const values=[], bluffs=[];
      for(const [target,pool] of [
        [values,available.filter(c=>rs.includes(c>>2))],
        [bluffs,available.filter(c=>c%4===s&&!rs.includes(c>>2))]
      ]) {
        shuffle(pool);
        for(let i=0;i<pool.length && target.length<10;i++)
          for(let j=i+1;j<pool.length && target.length<10;j++) {
            const cards=[pool[i],pool[j]];
            const v=rank([...board,...cards]);
            if(target===values ? v>h && Math.floor(v/15**5)<=3 : v<15**5)
              target.push(cards);
          }
      }
      if(values.length<4||bluffs.length<3) continue;
      const [profile,bw,vw]=pick(profiles);
      const pot=pick([12,18,24,30,36,48]), bet=pot*pick([2,3,4,6,9])/6;
      const range=shuffle([...shuffle(values).slice(0,pick([3,4])).map(cards=>({cards,weight:vw})),
        ...shuffle(bluffs).slice(0,pick([1,2,3])).map(cards=>({cards,weight:bw}))]);
      const spot={hero,board,profile,pot,bet,range,kind};
      const answer=solve(spot);
      if(answer.best!=='either' && Math.abs(answer.ev)>=0.1) return spot;
    }
    throw Error('Не удалось подобрать раздачу');
  }
  return {face,rank,solve,generate};
})();
if(typeof module!=='undefined') module.exports=River;
