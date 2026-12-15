import test from 'node:test';import assert from 'node:assert/strict';import {emptyState,monthlyCostAndCash} from '../finance.js';
test('monthly cost and cash are kept apart, exact in paise, oldest first and limited',()=>{
 const s=emptyState();
 s.bills.push({id:'b1',date:'2026-02-10',total:1_234_500},{id:'b2',date:'2026-02-28',total:500},{id:'b3',date:'2026-01-05',total:99});
 s.payments.push({id:'p1',date:'2026-02-11',amount:700},{id:'p2',date:'2026-03-01',amount:5});
 assert.deepEqual(monthlyCostAndCash(s),[{month:'2026-01',cost:99,paid:0},{month:'2026-02',cost:1_235_000,paid:700},{month:'2026-03',cost:0,paid:5}]);
 assert.deepEqual(monthlyCostAndCash(s,1),[{month:'2026-03',cost:0,paid:5}]);
 assert.deepEqual(monthlyCostAndCash(emptyState()),[]);
});
