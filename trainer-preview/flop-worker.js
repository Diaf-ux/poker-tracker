importScripts('preflop.js?v=2','river.js?v=17','tasks.js?v=7');
onmessage=({data})=>postMessage(PokerTasks.create('flop-bet',{
  profile:data.profile,preview:task=>postMessage(task)
}));
