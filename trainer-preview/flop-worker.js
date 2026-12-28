importScripts('preflop.js?v=4','river.js?v=20','tasks.js?v=10');
onmessage=({data})=>postMessage(PokerTasks.create('flop-bet',{
  profile:data.profile,preview:task=>postMessage(task)
}));
