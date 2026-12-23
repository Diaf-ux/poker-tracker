importScripts('river.js?v=12','tasks.js?v=3');
onmessage=({data})=>postMessage(PokerTasks.create('flop-bet',{profile:data.profile}));
