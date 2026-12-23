importScripts('river.js?v=13','tasks.js?v=4');
onmessage=({data})=>postMessage(PokerTasks.create('flop-bet',{profile:data.profile}));
