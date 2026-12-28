// Explanations consume the same evaluated hands and scenarios as grading.
const PokerCoach=(engine=>{
  const names={fold:'фолд',call:'колл',raise:'рейз'};
  const words=['двойка','тройка','четвёрка','пятёрка','шестёрка','семёрка','восьмёрка','девятка','десятка','валет','дама','король','туз'];
  const pct=x=>x>0&&x<.005?'<1%':x<1&&x>.995?'>99%':Math.round(x*100)+'%';
  const bb=x=>Number(x.toFixed(2)).toLocaleString('ru-RU')+' ББ';
  const face=c=>engine.face(c).replace('T','10');
  const changes={
    reraiseLow:'BB реже повышает повторно',reraiseHigh:'BB чаще повышает повторно',
    callOddsLow:'BB реже уравнивает рейз',callOddsHigh:'BB чаще уравнивает рейз',
    airLow:'BB реже ставит со слабыми руками',airHigh:'BB чаще ставит со слабыми руками',
    lowBluff:'BB реже блефует на ривере',highBluff:'BB чаще блефует на ривере',
    thinValue:'BB чаще ставит со средними руками'
  };
  function holding(value){
    const rank=i=>['2','3','4','5','6','7','8','9','10','J','Q','K','A'][Math.floor(value/15**i)%15-2];
    const label=engine.label(value).toLowerCase();
    if(label==='две пары')return 'две пары ('+rank(4)+' и '+rank(3)+'), кикер '+rank(2);
    if(label==='старшая карта')return 'старшая карта '+rank(4);
    if(label==='пара')return 'пара '+['двоек','троек','четвёрок','пятёрок','шестёрок','семёрок','восьмёрок','девяток','десяток','валетов','дам','королей','тузов'][Math.floor(value/15**4)%15-2];
    return engine.label(value).replace(/^./,c=>c.toLowerCase());
  }
  function boardTip({spot:p,solution:s,street}){
    const hand=engine.rank([...p.hero,...p.board]);
    const start='У тебя '+holding(hand)+'. ';
    if(street==='river'){
      if(s.hands.every(h=>h.outcome===0))return 'Лучшая пятёрка лежит на столе. На вскрытии вы всегда делите банк.';
      if(!s.hands.some(h=>h.outcome<0))return start+'Сильнее руки у соперника быть не может.';
      if(hand===engine.rank(p.board))return 'Ты играешь пятью картами со стола. На вскрытии можно только поделить банк или проиграть.';
      // A rank is a guaranteed threat only if every legal holding containing it wins.
      const threats=words.map((name,i)=>{
        const rows=s.hands.filter(h=>h.cards.some(c=>(c>>2)===i));
        if(!rows.length||rows.some(h=>h.outcome>=0))return null;
        return {name,mass:rows.reduce((v,h)=>v+h.weight,0)};
      }).filter(t=>t?.mass>0).sort((a,b)=>b.mass-a.mass);
      if(threats.length&&s.loss>.25){
        const list=threats.slice(0,2).map(t=>t.name).join(' или ');
        return start+'Если у соперника есть '+list+', он уже впереди.';
      }
      const wins=s.hands.filter(h=>h.weight>0&&h.outcome>0).sort((a,b)=>b.weight-a.weight);
      const losses=s.hands.filter(h=>h.weight>0&&h.outcome<0).sort((a,b)=>b.weight-a.weight);
      const show=h=>h.cards.map(face).join(' ');
      if(!losses.length)return start+'В диапазоне BB нет рук сильнее твоей.';
      if(wins.length)return start+'Например, ты бьёшь '+show(wins[0])+', но проигрываешь '+show(losses[0])+'.';
      return start+'На вскрытии ты не бьёшь ни одну возможную руку BB.';
    }
    const cards=street==='flop'?s.turns:s.rivers;
    const good=cards.reduce((a,b)=>a.equity>b.equity?a:b);
    const bad=cards.reduce((a,b)=>a.equity<b.equity?a:b);
    if(good.equity-bad.equity>.15){
      const on=street==='flop'?'на тёрне':'на ривере';
      return start+'Без новых ставок твоя доля банка с '+face(good.card)+' '+on+' — '+pct(good.equity)+', а с '+face(bad.card)+' — '+pct(bad.equity)+'.';
    }
    return start+(p.stack===p.bet?'BB уже в олл-ине. Осталась одна карта до вскрытия.':'Ты действуешь после BB и увидишь его ход на следующей улице.');
  }
  function callTip({spot:p,solution:s,street}){
    const final=street==='river'||p.stack===p.bet;
    const price=p.bet===p.pot?'банк':p.bet===p.pot/2?'полбанка':pct(p.bet/p.pot)+' банка';
    const prefix='«'+p.profile+'» ставит '+price+'. ';
    if(final){
      const cost=bb(p.bet),returned=bb(p.bet+s.ev);
      const read=street==='river'&&p.profile==='Телефон'&&s.ev<0?
        '«Телефон» редко блефует на ривере. ':prefix;
      if(cost===returned)return read+'Колл почти в ноль. Даже небольшое изменение частоты блефа может повлиять на результат.';
      return read+'За колл ты платишь '+cost+', а из банка в среднем получаешь '+returned+'.';
    }
    const base=s.equity*(p.pot+2*p.bet)-p.bet;
    if(base*s.ev<0)return prefix+(s.ev>0?
      'Без будущих ставок колл был бы в минусе. Возможность поставить самому или вовремя сбросить меняет решение.':
      'Если бы вы сразу дошли до вскрытия, колл окупился бы. Будущие ставки делают его убыточным.');
    const next=street==='flop'?s.turns:s.rivers;
    const freq=next.reduce((sum,c)=>sum+c.probability*c.bets.filter(b=>b.action==='fold').reduce((n,b)=>n+b.probability,0),0);
    if(s.ev<0&&freq>.2)return prefix+'После колла примерно в '+pct(freq)+' случаев придётся сбросить на следующую ставку BB.';
    const plan=next.filter(c=>c.afterCheck==='bet').sort((a,b)=>b.equity-a.equity)[0];
    if(s.ev>0&&plan)return 'Ты в позиции. Например, если после колла выйдет '+face(plan.card)+' и BB сыграет чек, по модели выгодно поставить самому.';
    return prefix+(s.ev>0?'Даже с учётом будущих ставок колл в среднем приносит фишки.':'Колл в среднем теряет фишки, даже если дальше выбирать лучший доступный ход.');
  }
  function raiseTip(s){
    const r=s.raise,back=r.reraise;
    if(s.best==='raise'){
      if(r.nonFold<0)return 'Рейз окупается за счёт фолдов. По модели BB сбросит в '+pct(r.fold)+' случаев. Если он продолжит, ты в среднем потеряешь фишки.';
      if(r.called>0)return 'BB уравняет рейз примерно в '+pct(r.call)+' случаев. Даже тогда ты в среднем заработаешь на этой раздаче.';
      return 'С рейзом можно забрать банк сразу. Даже когда BB продолжает, в среднем ты не теряешь фишки.';
    }
    if(back&&back.action==='fold'&&r.ev-back.probability*back.ev>s.ev&&s.ev>0)
      return 'На повторное повышение BB выгоднее сбросить. Тогда ты потеряешь весь свой рейз. Колл обходится выгоднее.';
    if(r.nonFold<0&&r.ev<0&&pct(r.breakEven)!==pct(r.fold))return 'Чтобы рейз окупился, BB должен сбрасывать в '+pct(r.breakEven)+' случаев. По модели он сбросит лишь в '+pct(r.fold)+'.';
    if(r.equity<s.equity-.05)return 'Когда BB уравнивает твой рейз, твоя доля банка при вскрытии падает с '+pct(s.equity)+' до '+pct(r.equity)+'.';
    return 'С учётом ответов BB рейз в среднем приносит на '+bb(s.evByAction[s.best]-r.ev)+' меньше, чем '+names[s.best]+'.';
  }
  function lesson(task){
    const {solution:s,spot:p,street}=task,r=s.raise;
    if(street==='river'&&r&&s.best==='raise'&&r.nonFold<0&&r.foldExample){
      return 'Смысл блефа — выбить руку сильнее твоей. Например, '+r.foldExample.map(face).join(' ')+
        ' тебя бьёт, но в модели чаще сдаётся на рейз.';
    }
    if(street==='river'&&r&&r.reraise?.action==='fold'&&r.reraise.probability>.12&&s.best!=='raise'){
      return 'Если BB повысит снова, выгоднее сбросить. К этому моменту ты уже вложишь '+bb(r.to)+'.';
    }
    if(street!=='river'&&p.stack>p.bet){
      const cards=street==='flop'?s.turns:s.rivers;
      const line=cards.find(c=>c.afterCheck==='bet'&&c.bets.some(b=>b.action==='fold'));
      if(line){
        const bet=line.bets.find(b=>b.action==='fold');
        return 'После колла у тебя последнее слово. Если выйдет '+face(line.card)+', после чека BB можно поставить, а на ставку '+bb(bet.amount)+' лучше сбросить.';
      }
    }
    if(street==='river'&&p.profile==='Телефон'&&s.best==='fold'&&p.bet>=p.pot)
      return '«Телефон» часто платит за просмотр карт, но редко блефует. Его крупная ставка в этой модели заслуживает доверия.';
    return '';
  }
  function blocker(task){
    const {hero,board}=task.spot;
    if(board.length!==5)return '';
    const mine=engine.rank([...hero,...board]);
    const groups=new Map();
    for(let a=0;a<52;a++)if(!board.includes(a))
      for(let b=a+1;b<52;b++)if(!board.includes(b)){
        const value=engine.rank([...board,a,b]);
        if(value<=mine)continue;
        const key=engine.label(value);
        let row=groups.get(key);
        if(!row){row={name:key,all:0,blocked:0};groups.set(key,row)}
        row.all++;
        if(hero.includes(a)||hero.includes(b))row.blocked++;
      }
    const row=[...groups.values()].sort((a,b)=>b.blocked-a.blocked)[0];
    if(!row?.blocked)return '';
    return 'Блокеры — твои карты, которые соперник уже не получит. Для комбинации «'+row.name+
      '» сильнее твоей они исключают '+row.blocked+' из '+row.all+' возможных рук. Это подсчёт карт без учёта ставок.';
  }
  function explain(task,choice){
    const s=task.solution;
    const tips=[boardTip(task)];
    const list=a=>a.map(x=>names[x]).join(' или ');
    if(!s.stable){
      const alt=s.checks.find(c=>c.winners.join()!==s.correct.join());
      const reason=changes[alt.name]||'меняется предполагаемый набор рук BB';
      tips.push('В базовой модели выгоднее '+list(s.correct)+'. Если '+reason+', лучший ответ — '+list(alt.winners)+'.');
    }else if(s.best==='either'){
      tips.push('По расчёту одинаково выгодны '+list(s.correct)+'. Любой из этих ответов засчитывается.');
    }else{
      if(s.best!=='raise'||choice==='call')tips.push(callTip(task));
      if(s.best==='call'&&choice==='call'&&s.raise&&s.raise.equity<s.equity-.12)
        tips.push(raiseTip(s));
      if(s.best==='raise'&&choice==='call'&&s.ev>0)tips[1]='Колл тоже в плюсе, но рейз в среднем приносит ещё '+bb(s.raise.ev-s.ev)+'.';
      if(s.raise&&(choice==='raise'||s.best==='raise'))tips.push(raiseTip(s));
    }
    const extra=lesson(task);
    if(extra&&tips.length<3&&!tips[1].includes('редко блефует')&&!tips[1].includes('Ты в позиции'))tips.push(extra);
    return tips;
  }
  return {explain,blocker};
})(typeof module==='undefined'?River:require('./river.js'));
if(typeof module!=='undefined')module.exports=PokerCoach;
