const PreflopLesson=(()=>{
  'use strict';
  const P=typeof module==='undefined'?Preflop:require('./preflop');
  const labels={fold:'Фолд',check:'Чек',limp:'Лимп',call:'Колл',open:'Рейз',isolate:'Рейз',threeBet:'3-бет',fourBet:'4-бет'};
  const titles=['Первый ход','После лимпов','Защита BB','Против 3-бета','Без рейза'];
  const pick=(a,r)=>a[Math.floor(r()*a.length)];
  function series(r=Math.random){
    const pool=titles.map((_,i)=>i);
    return titles.map(()=>pool.splice(Math.floor(r()*pool.length),1)[0]);
  }
  function create(kind,selected,r=Math.random){
    const depth=pick([50,100,100,100,200],r),open=pick([2.5,3,2.5,3,5,10],r);
    const profile=selected||pick(P.profiles,r);
    const rival=['BB','UTG',pick(['HJ','CO','BTN'],r),'BB','UTG'][kind];
    let s=P.start({depth,open,players:{[rival]:profile}});
    const act=a=>{s=P.step(s,a)};
    const until=seat=>{while(s.queue[0]!==seat)act('fold')};
    if(kind===0)until(pick(['UTG','HJ','CO','BTN'],r));
    if(kind===1||kind===4){
      const n=pick([1,2,3],r);
      for(let i=0;i<n;i++)act('limp');
      until(kind===1?'BTN':'BB');
    }
    if(kind===2||kind===3){
      until(kind===2?rival:pick(['HJ','CO','BTN'],r));
      act('open');until('BB');
      if(kind===3)act('threeBet');
    }
    const c=P.context(s);
    // Stratify lessons by the primary action, then draw a legal combo
    // conditional on the hero's own earlier decisions.
    const groups=new Map(),matrix=P.matrix(s);
    for(const row of P.range(s,c.pos)){
      const freq=matrix[P.name(...row.cards)];
      const best=primary(freq);
      if(!groups.has(best))groups.set(best,[]);
      groups.get(best).push(row);
    }
    const pool=pick([...groups.values()],r);
    let u=r()*pool.reduce((a,h)=>a+h.weight,0);
    const hero=(pool.find(h=>(u-=h.weight)<0)||pool.at(-1)).cards.slice();
    const freq=P.weights(s,...hero);
    return {street:'preflop',kind,title:titles[kind],state:s,c,rival,profile,hero,freq,actions:Object.keys(freq)};
  }
  function primary(freq){
    return Object.keys(freq).reduce((a,b)=>freq[a]>=freq[b]?a:b);
  }
  // The cut-off is a teaching rule, not an EV estimate.
  function borderline(t){
    return t.kind===0&&t.freq.open>=.25&&t.freq.fold>=.25;
  }
  function grade(t,a){
    if(!t.actions.includes(a))throw Error('Illegal action');
    const best=primary(t.freq);
    const mixed=borderline(t);
    const neutral=mixed&&(a==='open'||a==='fold');
    return {best,mixed,neutral,good:neutral?null:t.freq[a]===t.freq[best]?true:t.freq[a]>0?null:false};
  }
  function explain(t,fmt){
    const {state:s,c,hero,freq,kind}=t;
    const h=P.name(...hero),best=primary(freq);
    const hand=h.length===2?'Карманная пара':h.endsWith('s')?'Одномастные карты':'Разномастные карты';
    const behind=s.queue.length-1;
    const context=[
      'До тебя никто не вошёл. После тебя ходят ещё '+behind+' игроков. Чем их больше, тем выше шанс встретить сильную руку.',
      'В банк уже вошли по 1 ББ. Лимп позволяет дёшево посмотреть флоп, если блайнды не повысят. Рейз может сократить число соперников.',
      'Ты уже поставил 1 ББ. Чтобы увидеть флоп, нужно добавить '+fmt(c.call)+' ББ. После колла торги закончатся, но на флопе ты ходишь первым.',
      'Ты уже вложил '+fmt(c.paid)+' ББ. BB повысил до '+fmt(s.price)+' ББ. Колл стоит ещё '+fmt(c.call)+' ББ. На флопе первым ходит BB.',
      'Большой блайнд уже внесён. Чек открывает флоп бесплатно. Повышая, ты рискуешь ещё '+fmt(c.to-c.paid)+' ББ.'
    ][kind];
    const reason=best==='fold'?'С этой рукой модель чаще сохраняет оставшиеся фишки.':
      best==='check'?'Модель предпочитает увидеть флоп без доплаты.':
      best==='limp'?'С этой рукой модель чаще входит за 1 ББ и оставляет банк небольшим.':
      best==='call'?'Модель чаще уравнивает ставку и оставляет решение о дальнейшем риске до флопа.':
      'Модель чаще повышает до '+fmt(c.to)+' ББ. Если все сбросят, ты заберёшь банк сразу.';
    const tips=[hand+' · '+h+'. '+context,reason];
    if(borderline(t)){
      const detail=h[0]==='A'&&h.endsWith('s')?
        'Одномастный туз может собрать старший флеш. Но если на стол выйдет туз, соперник с тузом и старшей второй картой может тебя обыграть.':
        'Рейз может забрать блайнды сразу. Если за тобой часто повышают, фолд помогает избежать дорогого продолжения.';
      tips[1]=detail+' В нашей модели и рейз, и фолд встречаются хотя бы в четверти случаев. Оба хода сохраняют комбо без очков.';
    }
    // Replay the public line at another sizing only if our earlier action
    // remains supported with this holding. No alternative EV is implied.
    if(kind!==4){
      for(const open of [3,5,2.5,10]){
        if(open===s.open)continue;
        let alt=P.start({...s,open}),valid=true;
        for(const e of s.history){
          if(e.pos===c.pos&&!P.weights(alt,...hero)[e.action]){valid=false;break}
          alt=P.step(alt,e.action);
        }
        if(!valid)continue;
        const row=P.weights(alt,...hero),other=primary(row);
        if(other===best||row[other]<=row[best]||borderline({...t,freq:row}))continue;
        const size=kind===3?'ты открыл до '+fmt(open)+' ББ, а BB повысил до '+fmt(alt.price):
          kind===2?s.aggressor+' открыл до '+fmt(open):'размер рейза был '+fmt(P.context(alt).to);
        tips.push('Если бы '+size+' ББ, первым выбором модели стал бы '+labels[other].toLowerCase()+' ('+fmt(row[other]*100)+'%).');
        break;
      }
    }
    return tips;
  }
  return {create,series,grade,labels,explain};
})();
if(typeof module!=='undefined')module.exports=PreflopLesson;
