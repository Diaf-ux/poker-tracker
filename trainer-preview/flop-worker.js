importScripts('river.js?v=15','tasks.js?v=6');
onmessage=({data})=>postMessage(PokerTasks.create('flop-bet',{
  profile:data.profile,preview:task=>postMessage(task)
}));
