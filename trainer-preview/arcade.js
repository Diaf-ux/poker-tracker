const arcade=(()=>{
  const by=id=>document.getElementById(id);
  const read=(k,f)=>{try{return localStorage.getItem('pop-'+k)??f}catch{return f}};
  const save=(k,v)=>{try{localStorage.setItem('pop-'+k,v)}catch{}};
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let pixel=read('style','pixel')==='pixel',sound=read('sound','on')==='on',audio;
  let fx=reduced.matches?2:Number(read('effects',1));
  let streak=0,total=0;
  function paint(){
    document.body.classList.toggle('pop',pixel);
    document.body.dataset.fx=fx;
    by('skin').textContent=pixel?'Классика':'Аркада';
    by('audio').textContent=sound?'♪ Вкл':'♪ Выкл';
    by('effects').textContent='Эффекты · '+['Полные','Лёгкие','Выкл'][fx];
  }
  function beep(notes){
    if(!sound||!pixel||document.hidden)return;
    try{
      audio=audio||new (window.AudioContext||window.webkitAudioContext)();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
      notes.forEach((f,i)=>{
        const o=audio.createOscillator(),v=audio.createGain(),t=audio.currentTime+i*.08;
        o.type='square';o.frequency.value=f;
        v.gain.setValueAtTime(.025,t);v.gain.exponentialRampToValueAtTime(.0001,t+.1);
        o.connect(v);v.connect(audio.destination);o.start(t);o.stop(t+.11);
      });
    }catch{}
  }
  by('skin').onclick=()=>{pixel=!pixel;save('style',pixel?'pixel':'classic');paint()};
  by('audio').onclick=()=>{sound=!sound;save('sound',sound?'on':'off');paint();beep([523,784])};
  by('effects').onclick=()=>{fx=(fx+1)%3;save('effects',fx);paint()};
  document.addEventListener('visibilitychange',()=>document.body.classList.toggle('paused',document.hidden));
  by('rival').onclick=()=>{
    const panel=by('opponent-settings'); panel.open=true; panel.scrollIntoView({block:'start'});
  };
  function hud(){
    by('points').textContent=total;by('combo').textContent='×'+streak;
  }
  paint();hud();
  return {
    reset(){total=streak=0;hud()},
    deal(profile){
      by('rival').textContent='BB · '+profile+' ⓘ';
      by('arena').dataset.face='cat';
      by('bonus').textContent='';
    },
    grade(good){
      const ok=good===true,skip=good===null;
      if(!skip)streak=ok?streak+1:0;
      const gain=ok?100*streak:0;
      total+=gain;hud();
      const face=skip?'cat':!ok?'smug':streak===5?'star':streak>=3?'tilt':'shock';
      by('arena').dataset.face=face;
      by('bonus').style.setProperty('--reaction','var(--'+face+')');
      by('bonus').textContent=(skip?'Без оценки':ok?'+'+gain+' · Комбо ×'+streak:'Комбо сброшено')+' · '+total+' очк.';
      if(!skip)beep(ok?[392,523,659,784,988,1175,1319].slice(0,streak+2):[294,220,147]);
    },
    smooth(){return !reduced.matches&&(!pixel||fx!==2)}
  };
})();
