importScripts('preflop.js?v=4','river.js?v=19','tasks.js?v=9');
onmessage=({data})=>postMessage(PokerTasks.create('flop-bet',{
  profile:data.profile,preview:task=>postMessage(task)
}));
