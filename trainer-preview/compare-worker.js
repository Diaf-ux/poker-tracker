importScripts('preflop.js?v=2','river.js?v=17','tasks.js?v=7','coach.js?v=4');
onmessage=({data})=>{
  try{
    const task=PokerTasks.replay(data.spec);
    const {correct,stable,equity,evByAction,raise}=task.solution;
    postMessage({correct,stable,equity,evByAction,to:raise?.to,fold:raise?.fold,tips:PokerCoach.explain(task,data.choice)});
  }catch(error){postMessage({error:String(error)})}
};
