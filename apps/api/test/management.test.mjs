import test from 'node:test';
import assert from 'node:assert/strict';
import { saveRecord, validateHours } from '../dist/businesses/management.js';
import { BusinessesService } from '../dist/businesses/businesses.service.js';
import { requestScope } from '../dist/auth/request-scope.js';
import { AppointmentsService } from '../dist/appointments/appointments.service.js';

const id = '10000000-0000-0000-0000-000000000001';
const service = {record:'service',id:'',name:'Haircut',kind:'salon_service',duration:'45',
  price:'125.25',branches:[id],active:true,atLocation:true};

test('branch hours support split shifts and reject overlapping or invalid times', () => {
  const hours={mon:[['09:00','12:00'],['13:00','18:00']],tue:[]};
  assert.deepEqual(validateHours(hours),hours);
  for(const bad of [{mon:[['12:00','12:00']]},{mon:[['09:00','11:00'],['10:30','12:00']]},
    {sun:[['21:00','25:00']]},{monday:[]},null]) assert.throws(()=>validateHours(bad));
});

test('appointments respect branch local hours including lunch breaks', async () => {
  const api = new AppointmentsService();
  const client = {query:async()=>({rows:[{timezone:'Asia/Kolkata',operating_hours:{mon:[['09:00','12:00'],['13:00','18:00']]}}]})};
  const visit=(start,end)=>api.checkHours(client,'business',id,new Date('2026-12-21T'+start+':00+05:30'),new Date('2026-12-21T'+end+':00+05:30'));
  await visit('09:00','12:00');
  await assert.rejects(visit('11:45','12:15'),/outside/);
  await assert.rejects(visit('12:00','13:00'),/outside/);
});

test('owner mutations require matching business session and owner identity', async () => {
  let calls=0;
  const api = new BusinessesService({withUserTransaction:(_,fn)=>fn({query:async()=>{calls++;return {rowCount:0};}})});
  for (const scope of [{scope:'customer'},{scope:'business',businessId:'other'},{scope:'business',businessId:'business'}])
    await assert.rejects(requestScope.run(scope,()=>api.manage('staff','business',service)),e=>e.getStatus()===403);
  assert.equal(calls,1);
});

test('service saves integer minor units and retains existing branch overrides', async () => {
  const queries=[];
  const client={query:async(sql,args)=>{queries.push({sql,args});return {rows:[{id}]};}};
  assert.equal(await saveRecord(client,'business',service),id);
  assert.deepEqual(queries[0].args,['business','Haircut','salon_service',45,12525,true,true]);
  assert.match(queries[1].sql,/NOT .*ANY/);
  assert.match(queries[2].sql,/ON CONFLICT DO NOTHING/);
  for(const change of [{duration:'0'},{price:'-1'},{price:'1.003'},{branches:[]},{branches:['invalid']}])
    await assert.rejects(saveRecord(client,'business',{...service,...change}));
  assert.equal(queries.length,3);
});

test('reactivating a provider checks capacity before writing', async () => {
  const client={query:async sql=>{assert.match(sql,/^SELECT/);return {rowCount:0};}};
  await assert.rejects(saveRecord(client,'business',{record:'provider',id,name:'Test',branches:[id],price:'',status:'active'},
    {assertWithinLimit:async()=>{throw Error('capacity');}}),/capacity/);
});

test('staff changes cannot assign an owner role',async()=>{
  await assert.rejects(saveRecord({},'business',{record:'member',id,status:'active',role:'owner'}),/Invalid role/);
});

test('the last active branch cannot be deactivated',async()=>{
  const client={query:async sql=>{
    assert.match(sql,/^SELECT/);
    return {rowCount:sql.includes('pg_timezone')?1:0,rows:[{id,status:'active'}]};
  }};
  await assert.rejects(saveRecord(client,'business',{record:'branch',name:'Main',id,slug:'main',status:'inactive',timezone:'Asia/Kolkata'}),/at least one/);
});
