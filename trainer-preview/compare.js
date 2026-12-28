// The original task and its grade stay untouched. Only a copied spec goes to the worker.
const TrainerCompare=(()=>{
  const byId=id=>document.getElementById(id);
  const panel=byId('compare'),who=byId('compare-profile'),size=byId('compare-size');
  const body=byId('compare-body'),status=byId('compare-status');
  const labels={raise:'Рейз',call:'Колл',fold:'Фолд'};
  const fmt=x=>Number(x.toFixed(2)).toLocaleString('ru-RU');
  const pct=x=>fmt(100*x)+'%';
  const actions=r=>r.correct.map(a=>labels[a]).join(' / ')+(r.stable?'':' · спорно');
  const money=n=>n==null?'—':(n>0?'+':'')+fmt(n);
  let worker,original,choice;
  const cache=new Map();
  function cancel(){
    worker?.terminate();worker=null;
  }
  function clear(){
    cancel();cache.clear();original=null;panel.hidden=true;panel.open=false;
    body.replaceChildren();status.textContent='';
  }
  function show(r){
    const base=original.solution;
    const same=who.value===original.spot.profile&&+size.value===original.spot.bet;
    status.textContent=same?'Исходная раздача':actions(base)+' → '+actions(r);
    const table=document.createElement('table');
    function row(name,a,b,head=false){
      const tr=table.insertRow();
      for(const v of [name,a,b]){
        const cell=document.createElement(head?'th':'td');
        cell.textContent=v;tr.appendChild(cell);
      }
    }
    row('Показатель','Было','Сейчас',true);
    row('Эквити',pct(base.equity),pct(r.equity));
    for(const key of ['fold','call','raise'])row(labels[key],money(base.evByAction[key]),money(r.evByAction[key]));
    if(base.raise&&r.to)row('BB сбросит на рейз',pct(base.raise.fold),pct(r.fold));
    const note=document.createElement('small');
    note.textContent='Средний результат в ББ. '+(r.to?'Новый рейз до '+fmt(r.to)+' ББ.':'BB уже в олл-ине.');
    body.replaceChildren(table,note);
    if(!same&&r.to&&base.raise&&Math.abs(r.fold-base.raise.fold)>.03){
      const read=document.createElement('p');
      read.textContent='При этих условиях BB '+(r.fold>base.raise.fold?'чаще сдаётся. Забрать банк блефом проще.':'реже сдаётся. Забрать банк блефом труднее.');
      body.appendChild(read);
    }
    if(!same)for(const text of r.tips.slice(1)){
      const p=document.createElement('p');p.textContent=text;body.appendChild(p);
    }
    byId('compare-reset').disabled=same;
  }
  function update(){
    cancel();
    if(!original||!panel.open)return;
    const spec={...original.spec,profile:who.value,bet:+size.value};
    const key=JSON.stringify(spec);
    if(cache.has(key))return show(cache.get(key));
    body.replaceChildren();
    byId('compare-reset').disabled=false;
    status.textContent='Считаю другой вариант…';
    function failed(){
      cancel();
      status.textContent='Не удалось пересчитать. Выбери другой вариант или верни исходный.';
    }
    try{
      const w=worker=new Worker('compare-worker.js?v=5');
      w.onmessage=({data})=>{
        if(w!==worker)return;
        if(data.error)return failed();
        cancel();cache.set(key,data);show(data);
      };
      w.onerror=()=>{if(w===worker)failed()};
      w.postMessage({spec,choice});
    }catch{failed()}
  }
  function reset(){
    who.value=original.spot.profile;
    size.value=String(original.spot.bet);update();
  }
  function init(task,answer){
    clear();original=task;choice=answer;
    const {spot:s,solution:r}=task;
    who.replaceChildren();size.replaceChildren();
    for(const name of Object.keys(River.notes))if(s.model!==River.legacyModel||name!=='Любитель')who.add(new Option(name,name));
    if(task.spec.mode==='turn-all-in')size.add(new Option('Олл-ин · '+fmt(s.bet)+' ББ',s.bet));
    else for(const ratio of [1/3,.5,2/3,.75,1,1.5]){
      const bet=Math.round(s.pot*ratio*100)/100;
      if(task.street==='river'?bet>s.stack:bet>=s.stack||ratio>1)continue;
      size.add(new Option(Math.round(ratio*100)+'% · '+fmt(bet)+' ББ',bet));
    }
    size.disabled=size.length===1;
    cache.set(JSON.stringify(task.spec),{...r,to:r.raise?.to,fold:r.raise?.fold});
    reset();panel.hidden=false;
  }
  who.onchange=size.onchange=update;
  panel.ontoggle=update;
  byId('compare-reset').onclick=reset;
  return {init,clear};
})();
