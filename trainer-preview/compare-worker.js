importScripts('river.js?v=16','tasks.js?v=6','coach.js?v=3');
onmessage=({data})=>{
  try{
    const task=PokerTasks.replay(data.spec);
    const {correct,stable,equity,evByAction,raise}=task.solution;
    postMessage({correct,stable,equity,evByAction,to:raise?.to,fold:raise?.fold,tips:PokerCoach.explain(task,data.choice)});
  }catch(error){postMessage({error:String(error)})}
};
