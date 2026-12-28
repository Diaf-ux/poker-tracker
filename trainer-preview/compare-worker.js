importScripts('preflop.js?v=4','river.js?v=20','tasks.js?v=10','coach.js?v=4');
onmessage=({data})=>{
  try{
    const task=PokerTasks.replay(data.spec);
    const {correct,stable,equity,evByAction,raise}=task.solution;
    postMessage({correct,stable,equity,evByAction,to:raise?.to,fold:raise?.fold,tips:PokerCoach.explain(task,data.choice)});
  }catch(error){postMessage({error:String(error)})}
};
