import test from 'node:test';import assert from 'node:assert/strict';import {changeEntry,paise,lineTotal,billTotal,emptyState,verifyState,dueForBill,availableForPayment,dueForPlan,breakdown,breakdownDetailed,monthlyTotals,summary,proportional,displayMoney,inputMoney,eventList,checkNewPayment} from '../finance.js';

test('linked instalments require the contract supplier at every state validation boundary',()=>{
 const state=emptyState();state.contracts=[{id:'agreement',vendor:' Supplier A ',amount:12345}];
 state.plans=[{id:'instalment',contractId:'agreement',vendor:'supplier a',amount:12345,due:'2026-10-26'}];
 assert.equal(verifyState(state),true);
 state.plans[0].vendor='Supplier B';assert.throws(()=>verifyState(state),/supplier does not match linked contract/);
 state.plans[0].vendor='';assert.equal(verifyState(state),true);
 assert.throws(()=>checkNewPayment(state,{vendor:'Supplier B',amount:12345,planId:'instalment'}),/recipient does not match/);
 assert.doesNotThrow(()=>checkNewPayment(state,{vendor:'Supplier A',amount:12345,planId:'instalment'}));
 state.payments=[{id:'cash',vendor:'Supplier B',amount:12345,planId:'instalment'}];assert.throws(()=>verifyState(state),/differs from linked instalment/);
 state.payments=[];
 state.plans[0].vendor='Supplier A';assert.equal(summary(state).invoiced,0);assert.equal(summary(state).paid,0);
});
test('integer paise and exact quantity arithmetic',()=>{assert.equal(paise('1,234.56'),123456);assert.equal(lineTotal('2.500','100.25'),25063);assert.equal(billTotal([{qty:'2.500',rate:'100.25'}],101,0,1),25163);assert.throws(()=>paise('1.123'));assert.throws(()=>paise('-5'))});
test('invoice payments and cash are not costs twice',()=>{const s=emptyState();s.bills=[{id:'b',total:50000,title:'Sump steel',lines:[{label:'Steel',qty:'1',rate:'500.00',unit:'kg',work:'Sump',place:'Site',value:50000}]}];s.payments=[{id:'p',amount:20000},{id:'p2',amount:15000}];s.allocations=[{id:'a',paymentId:'p',billId:'b',amount:20000}];verifyState(s);assert.equal(dueForBill(s,'b'),30000);assert.equal(availableForPayment(s,'p2'),15000);assert.equal(summary(s).invoiced,50000);assert.equal(summary(s).paid,35000);assert.equal(summary(s).owed,30000);assert.equal(summary(s).advances,15000)});
test('invalid allocations and missing plan references fail closed',()=>{const s=emptyState();s.bills=[{id:'b',total:100}];s.payments=[{id:'p',amount:100}];s.allocations=[{id:'a',paymentId:'p',billId:'b',amount:101}];assert.throws(()=>verifyState(s));s.allocations[0].amount=100;s.payments[0].planId='missing';assert.throws(()=>verifyState(s))});
test('indexed settlement validation preserves recipients, references and all overpayment guards',()=>{
 const fixture=()=>{const s=emptyState();s.bills=[{id:'b',vendor:' Supplier ',total:100}];s.payments=[{id:'p',vendor:'supplier',amount:100,planId:'plan'}];s.plans=[{id:'plan',vendor:'SUPPLIER',amount:100,due:'2026-10-11'}];s.allocations=[{id:'a',paymentId:'p',billId:'b',amount:100}];return s};
 assert.equal(verifyState(fixture()),true);
 for(const [mutate,message] of [
  [s=>s.bills[0].vendor='Different',/does not match bill vendor/],
  [s=>s.plans[0].vendor='Different',/differs from linked instalment recipient/],
  [s=>s.allocations[0].paymentId='missing',/Invalid payment allocation/],
  [s=>s.allocations[0].billId='missing',/Invalid payment allocation/],
  [s=>s.payments[0].planId='missing',/Missing linked plan/],
  [s=>s.payments[0].amount=99,/Payment is overallocated/],
  [s=>s.bills[0].total=99,/Bill is overpaid/],
  [s=>s.plans[0].amount=99,/Plan is overpaid/],
  [s=>s.plans[0].amount=0,/Invalid planned amount/],
  [s=>s.allocations.push({...s.allocations[0]}),/Duplicate allocation ID/]
 ]){const s=fixture();mutate(s);assert.throws(()=>verifyState(s),message)}
 const s=fixture();s.allocations[0].amount=50;assert.equal(verifyState(s),true);s.allocations[0].amount=101;assert.throws(()=>verifyState(s),/Payment is overallocated/);
});
test('indexed settlement totals reject integer overflow for payments, bills and plans',()=>{
 for(const dimension of ['payment','bill','plan']){
  const s=emptyState(),maximum=Number.MAX_SAFE_INTEGER;s.bills=[{id:'b',total:maximum}];s.payments=[{id:'p',amount:maximum},{id:'p2',amount:1}];
  if(dimension==='plan'){s.plans=[{id:'plan',amount:maximum,due:'2026-10-11'}];for(const p of s.payments)p.planId='plan'}
  else s.allocations=[{id:'a',paymentId:'p',billId:'b',amount:maximum},{id:'a2',paymentId:dimension==='payment'?'p':'p2',billId:'b',amount:1}];
  assert.throws(()=>verifyState(s),/Unsafe financial total/);
 }
});
test('posted aggregates and rolling 30-calendar-day outstanding plans stay safe',()=>{
 const max=Number.MAX_SAFE_INTEGER,s=emptyState();
 s.bills=[{id:'b1',total:max},{id:'b2',total:1}];assert.throws(()=>verifyState(s),/Unsafe financial total/);
 s.bills=[];s.payments=[{id:'p1',amount:max},{id:'p2',amount:1}];assert.throws(()=>verifyState(s),/Unsafe financial total/);
 s.payments=[];s.plans=[{id:'first',amount:max,due:'2026-01-01'},{id:'last',amount:1,due:'2026-01-31'}];
 assert.throws(()=>verifyState(s),/Unsafe financial total/);
 s.plans[1].due='2026-02-01';assert.equal(verifyState(s),true);
 s.plans[1].due='2026-01-31';s.payments=[{id:'paid',amount:1,planId:'first'}];assert.equal(verifyState(s),true);
 assert.equal(summary(s,new Date(2026,0,1,12)).planned,max);
 s.payments=[];s.plans[1].cancelled=true;assert.equal(verifyState(s),true);
});
test('summary uses 30 local calendar days across daylight-saving changes',()=>{
 const previous=process.env.TZ;process.env.TZ='America/New_York';
 try{const s=emptyState();s.plans=[{id:'day30',amount:9000,due:'2026-04-06'},{id:'day31',amount:1100,due:'2026-04-07'}];
  assert.equal(summary(s,new Date(2026,2,7,23)).planned,9000)}
 finally{if(previous===undefined)delete process.env.TZ;else process.env.TZ=previous}
});
test('complete contract schedules include cancelled plans while incomplete schedules stay uncapped',()=>{
 const s=emptyState();s.contracts=[{id:'complete',amount:300,scheduleComplete:true},{id:'incomplete',amount:100,scheduleComplete:false}];
 s.plans=[{id:'a',contractId:'complete',amount:100,due:'2026-01-01',cancelled:true},{id:'b',contractId:'complete',amount:200,due:'2026-02-10'},
  {id:'c',contractId:'incomplete',amount:Number.MAX_SAFE_INTEGER,due:'2026-03-20'},{id:'d',contractId:'incomplete',amount:1,due:'2026-05-01'}];
 assert.equal(verifyState(s),true);s.plans[0].amount=99;assert.throws(()=>verifyState(s),/Contract instalments do not reconcile/);
});
test('schedule and cash never silently merge',()=>{const s=emptyState();const now=new Date(),date=now.toISOString().slice(0,10);s.plans=[{id:'plan',title:'Engineer',amount:3125000,due:date}];verifyState(s);assert.equal(summary(s,now).planned,3125000);assert.equal(summary(s,now).paid,0);s.payments=[{id:'pay',amount:1000000,planId:'plan'}];assert.equal(dueForPlan(s,'plan'),2125000);assert.equal(summary(s,now).paid,1000000)});
test('split allocation totals exact and category rollups do not double count',()=>{assert.deepEqual(proportional(100,[1,1,1]),[33,33,34]);const s=emptyState();s.bills=[{id:'bill',total:100,lines:[{label:'A',work:'Sump',place:'Site',value:1},{label:'B',work:'Lift',place:'Site',value:1},{label:'C',work:'Sump',place:'Site',value:1}]}];const v=breakdown(s,'work');assert.equal(v.reduce((x,y)=>x+y[1],0),100)});
test('allocation remainder never assigns cost to a zero-value invoice line',()=>{
 for(const [weights,expected] of [[[100,100,0],[50,51,0]],[[0,100,0,100,0],[0,50,0,51,0]],[[100,0,0],[101,0,0]]]){
  const actual=proportional(101,weights);assert.deepEqual(actual,expected);assert.equal(actual.reduce((a,b)=>a+b,0),101);
 }
 assert.deepEqual(proportional(101,[0,0]),[101,0]);
 assert.deepEqual(proportional(0,[0,0]),[0,0]);
 const s=emptyState();s.bills=[{id:'bill',total:101,lines:[{label:'Steel',work:'Foundation',value:100},{label:'Cement',work:'Foundation',value:100},{label:'Free sample',work:'Finishing',value:0}]}];
 const groups=new Map(breakdown(s,'work'));assert.equal(groups.get('Foundation'),101);assert.equal(groups.get('Finishing'),0);
});


test('segmentation remains stable with many categories and blank labels',()=>{const s=emptyState();for(let i=0;i<120;i++){s.bills.push({id:'b'+i,total:10000+i,title:'Bill '+i,vendor:i%3===0?'':`Vendor ${i%8}`,lines:[{mode:'amount',directAmountPaise:10000+i,label:i%7===0?'':`Item ${i%11}`,work:i%5===0?'':`Stage ${i%9}`,place:i%4===0?'':`Zone ${i%6}`,value:10000+i}]})}verifyState(s);const info=breakdownDetailed(s,'work',5);assert.equal(info.total,s.bills.reduce((x,b)=>x+b.total,0));assert.ok(info.categoryCount>=5);assert.ok(info.segments.length>=5);assert.ok(info.segments.every(x=>x.value>=0&&x.share>=0));assert.ok(info.uncategorised>0);const supplier=breakdownDetailed(s,'vendor',5);assert.ok(supplier.segments.some(x=>x.name==='Unknown supplier'||x.name==='Other'||x.name.startsWith('Vendor')))});
test('monthly totals and breakdown do not overflow with larger datasets',()=>{const s=emptyState();for(let m=1;m<=18;m++){s.payments.push({id:'p'+m,amount:100000*m,date:`2026-${String((m%12)||12).padStart(2,'0')}-15`})}const months=monthlyTotals(s,12);assert.ok(months.length<=12);assert.ok(months.every(x=>x.value>0));});
test('display and input preserve paise at largest safely representable integers',()=>{
  const cases=[[0,'₹0','0.00'],[1,'₹0.01','0.01'],[123456789,'₹12,34,567.89','1234567.89'],[9007199254740991,'₹9,00,71,99,25,47,409.91','90071992547409.91']];
  for(const [value,label,input] of cases){assert.equal(displayMoney(value),label);assert.equal(inputMoney(value),input)}
});

test('positive invoice charges cannot be assigned to zero-value lines',()=>{
 const lines=[{mode:'amount',directAmountPaise:0,value:0,label:'Free steel'}];
 assert.throws(()=>billTotal(lines,100),/positive item amount/);
 const s=emptyState();s.bills=[{id:'b',total:100,lines,extras:100}];assert.equal(verifyState(s),true);
 assert.deepEqual(breakdown(s,'work'),[['Uncategorised',100]]);assert.deepEqual(breakdown(s,'material'),[['Unclassified invoice adjustments',100]]);
 assert.equal(billTotal(lines),0);
});
test('summary and activity index settlements once without record searches',()=>{
 const s=emptyState();s.bills=[{id:'b',total:1000,title:'Steel',vendor:'Supplier',work:'Frame'}];
 s.payments=[{id:'p',amount:500,planId:'plan',vendor:'Supplier',recordedAt:'2026-10-12T12:00:00Z'},{id:'advance',amount:200,vendor:'Supplier'}];
 s.allocations=[{id:'a',paymentId:'p',billId:'b',amount:300,recordedAt:'2026-10-12T13:00:00Z'}];
 s.plans=[{id:'plan',amount:500,title:'Paid',due:'2026-10-13'},{id:'later',amount:600,title:'Open',due:'2026-10-14'},{id:'cancelled',amount:700,due:'2026-10-15',cancelled:true}];
 // Record searches and per-record settlement filters must not return to these read paths.
 for(const list of [s.bills,s.payments,s.allocations,s.plans]){list.find=()=>{throw Error('Unexpected record search')};list.filter=()=>{throw Error('Unexpected settlement scan')}}
 // Summary legitimately filters plans once by date, rather than payments once per plan.
 s.plans.filter=Array.prototype.filter;
 assert.deepEqual(summary(s,new Date('2026-10-12T12:00:00Z')),{paid:700,invoiced:1000,owed:700,advances:400,planned:600,budget:0,files:0});
 const events=eventList(s);assert.equal(events.find(e=>e.id==='plan').status,'Completed');assert.equal(events.find(e=>e.id==='later').status,'Scheduled');
 assert.equal(events.find(e=>e.id==='a').party,'Supplier');assert.equal(events.find(e=>e.id==='a').work,'Frame');
 assert.deepEqual(eventList(s,{type:'allocation',query:'STEEL'}).map(e=>e.id),['a']);
});
test('payment review guards reject bill mismatch, overpayment and cancelled plans',()=>{
 const s=emptyState();s.bills=[{id:'b',vendor:'Supplier',total:100}];s.plans=[{id:'plan',vendor:'Supplier',amount:100,due:'2026-10-13',cancelled:true}];
 assert.throws(()=>checkNewPayment(s,{vendor:'Other',amount:50},{billId:'b',amount:50}),/does not match bill vendor/);
 assert.throws(()=>checkNewPayment(s,{vendor:'Supplier',amount:101},{billId:'b',amount:101}),/unpaid bill balance/);
 assert.throws(()=>checkNewPayment(s,{vendor:'Supplier',amount:50,planId:'plan'}),/cancelled instalment/);
 assert.throws(()=>checkNewPayment(s,{vendor:'Supplier',amount:50},{billId:'b',amount:0}),/valid allocation amount/);
 assert.doesNotThrow(()=>checkNewPayment(s,{vendor:' Supplier ',amount:50},{billId:'b',amount:50}));
});

test('editing a contract with an incomplete schedule leaves its remaining instalments unchanged',()=>{
 const s=emptyState();s.contracts.push({id:'c1',vendor:'V',title:'Roof',amount:100000,scheduleComplete:true,date:'2026-01-01'});
 for(const n of [1,2,3,4])s.plans.push({id:'p'+n,contractId:'c1',vendor:'V',title:'Roof - Instalment '+n+'/4',amount:25000,due:'2026-02-0'+n,cancelled:false});
 changeEntry(s,'plan','p3');assert.deepEqual(s.plans.map(p=>p.amount),[25000,25000,25000]);
 changeEntry(s,'contract','c1',{amount:120000});assert.deepEqual(s.plans.map(p=>p.amount),[25000,25000,25000]);
 assert.throws(()=>changeEntry(s,'contract','c1',{amount:74999}),/lower than its scheduled instalments/);
 changeEntry(s,'contract','c1',{amount:75000});assert.deepEqual(s.plans.map(p=>p.amount),[25000,25000,25000]);
 const full=emptyState();full.contracts.push({id:'c2',vendor:'V',title:'Floor',amount:100000,scheduleComplete:true,date:'2026-01-01'});
 for(const n of [1,2,3,4])full.plans.push({id:'q'+n,contractId:'c2',vendor:'V',title:'Floor - Instalment '+n+'/4',amount:25000,due:'2026-02-0'+n,cancelled:false});
 changeEntry(full,'contract','c2',{amount:120000});assert.deepEqual(full.plans.map(p=>p.amount),[30000,30000,30000,30000]);
});

test('contract title edits treat replacement text literally',()=>{
 const s=emptyState();s.contracts.push({id:'c1',vendor:'V',title:'Fee $&',amount:100,scheduleComplete:true,date:'2026-01-01'});
 s.plans.push({id:'p1',contractId:'c1',vendor:'V',title:'Fee $& - Instalment 1/1',amount:100,due:'2026-02-01',cancelled:false});
 changeEntry(s,'contract','c1',{notes:'only notes'});assert.equal(s.plans[0].title,'Fee $& - Instalment 1/1');
 changeEntry(s,'contract','c1',{title:"Gate $`X"});assert.equal(s.plans[0].title,"Gate $`X - Instalment 1/1");
});
