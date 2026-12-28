importScripts('preflop.js?v=3','river.js?v=18','tasks.js?v=8');
onmessage=({data})=>postMessage(PokerTasks.create('flop-bet',{
  profile:data.profile,preview:task=>postMessage(task)
}));
