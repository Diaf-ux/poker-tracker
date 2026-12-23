// One decision per task. The serializable spec excludes all derived ranges.
const PokerTasks=(engine=>{
  const version=1, model='postflop-11';
  const modes=new Map([
    ['flop-bet',{street:'flop',type:'turn-continuation',deal:engine.generateFlop,restore:engine.flopBet}],
    ['river',{
      street:'river',type:'river-call',
      deal:(random,profile)=>engine.generate(random,undefined,profile),
      restore:spec=>engine.build(spec)
    }],
    ['turn-bet',{
      street:'turn',type:'river-continuation',
      deal:(random,profile)=>engine.generateTurnBet(random,profile),
      restore:spec=>engine.turnBet(spec)
    }],
    ['turn-all-in',{
      street:'turn',type:'all-in-equity',
      deal:(random,profile)=>engine.generateTurn(random,profile),
      restore:spec=>engine.turnAllIn(spec)
    }]
  ]);
  function adapter(mode){
    if(!modes.has(mode)) throw Error('Unsupported task mode');
    return modes.get(mode);
  }
  function specFor(mode,s){
    return {version,model,mode,profile:s.profile,position:s.position,depth:s.depth,
      open:s.open,threeBet:s.threeBet,hero:s.hero.slice(),board:s.board.slice(),
      flop:s.flop,flopMove:s.flopMove,turn:s.turn??null,turnMove:s.turnMove??null,bet:s.bet};
  }
  function assemble(mode,s,r){
    const {street,type}=adapter(mode), spec=specFor(mode,s);
    const {hands,equity,threshold,ev}=r;
    let win=r.win,tie=r.tie;
    if(win===undefined){
      let w=0,t=0,total=0;
      for(const h of hands){
        total+=h.weight;
        if(h.outcome===1)w+=h.weight;
        if(h.outcome===0)t+=h.weight;
      }
      win=w/total;tie=t/total;
    }
    const raise=engine.raisePlan(s,r);
    const evByAction={fold:0,call:ev};
    if(raise)evByAction.raise=raise.ev;
    const actions=Object.keys(evByAction);
    const values=Object.values(evByAction).sort((a,b)=>b-a);
    const correct=actions.filter(a=>values[0]-evByAction[a]<1e-10);
    const best=correct.length>1?'either':correct[0];
    const gap=(values[0]-values[1])/(s.pot+2*s.bet);
    const difficulty=gap<.05?'hard':gap<.15?'medium':'easy';
    const tags=[street,'pot-odds',s.threeBet?'three-bet':'single-raised',
      s.position==='HU'?'heads-up':'six-max'];
    if(mode==='turn-bet'||mode==='flop-bet')tags.push('implied-odds','reverse-implied-odds');
    if(s.bet===s.stack)tags.push('all-in');
    if([s.flopMove,s.turnMove].includes('raise'))tags.push('check-raise');
    if(new Set(s.board.map(c=>c>>2)).size<s.board.length)tags.push('paired-board');
    if(raise)tags.push('raise-option');
    return {id:JSON.stringify(spec),spec,street,type,difficulty,tags,actions,
      spot:{...spec,pot:s.pot,stack:s.stack,invested:s.invested,dead:s.dead},
      solution:{best,equity,threshold,ev,evByAction,raise,correct,win,tie,loss:Math.max(0,1-win-tie),
        hands,rivers:r.rivers??[],turns:r.turns??[]}};
  }
  function create(mode,{random=Math.random,profile}={}){
    const s=adapter(mode).deal(random,profile);
    return assemble(mode,s,s.solution??engine.solve(s));
  }
  function replay(spec){
    if(spec.version!==version||spec.model!==model||!Number.isFinite(spec.bet))
      throw Error('Incompatible task');
    const a=adapter(spec.mode);
    const s=a.restore(spec);
    if(s.bet!==spec.bet)throw Error('Invalid call amount');
    return assemble(spec.mode,s,s.solution??engine.solve(s));
  }
  function grade(task,choice){
    if(!task.actions.includes(choice)) throw Error('Invalid action');
    const {correct,evByAction}=task.solution;
    const good=correct.includes(choice);
    const lossBB=good?0:Math.max(...Object.values(evByAction))-evByAction[choice];
    return {taskId:task.id,choice,good,lossBB};
  }
  return {create,replay,grade};
})(typeof module==='undefined'?River:require('./river.js'));
if(typeof module!=='undefined')module.exports=PokerTasks;
