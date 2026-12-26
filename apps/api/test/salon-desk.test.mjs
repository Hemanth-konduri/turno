import assert from 'node:assert/strict';
import test from 'node:test';
import { allocatePrice, minorUnits, serviceIds, SalonDeskController } from '../dist/salon/salon-desk.controller.js';
import { requestScope } from '../dist/auth/request-scope.js';

const business='b4000000-0000-0000-0000-000000000001';
const branch='295629b2-6b36-5750-9607-41d92210195c';
const first='31df64b1-18e2-5db7-9272-e4c403525b8d';
const second='9f2106d3-e79e-5ddd-9744-f1770ac4e5bb';

test('package selection requires distinct service IDs and preserves visit order',()=>{
  assert.deepEqual(serviceIds(second+','+first,2),[second,first]);
  for(const input of [first,first+','+first,first+',invalid','']) assert.throws(()=>serviceIds(input,2));
});

test('salon prices accept paise without negative or fractional minor units',()=>{
  assert.equal(minorUnits('799.99'),79999);
  assert.equal(minorUnits('0.10'),10);
  for(const price of ['1.001','-1','3e2','NaN',''])assert.throws(()=>minorUnits(price));
});

test('receipt line prices sum exactly to the package price',()=>{
  assert.deepEqual(allocatePrice([60000,30000],79999),[53333,26666]);
  for(const total of [0,1,555,19999,99999999]) {
    for(const prices of [[0,0,0],[1,1,1],[0,5,17,1],[9000,12000]]) {
      const lines=allocatePrice(prices,total);
      assert.equal(lines.reduce((n,x)=>n+x,0),total);
      assert(lines.every(x=>Number.isInteger(x)&&x>=0));
    }
  }
});

function desk(permissions,visit) {
  const c={async query(sql,args){
    if(sql.includes('role_permissions')) {
      assert.deepEqual(args.slice(0,2),[business,branch]);
      return {rows:[{permissions,own:[],packages:[],timezone:'Asia/Kolkata'}]};
    }
    if(sql.includes('FROM appointments')&&sql.includes('FOR UPDATE')) return {rows:[visit]};
    throw new Error('Unexpected query '+sql);
  }};
  const api=new SalonDeskController({withUserTransaction:(_,fn)=>fn(c)});
  return (action,fields={},selected=business)=>requestScope.run({scope:'business',businessId:selected},async()=>
    api.handle({userId:'user'},business,{branch,action,...fields}));
}

test('salon operations reject cross-business requests and unauthorized roles',async()=>{
  const call=desk(['appointment.read_own']);
  await assert.rejects(call('overview',{},'other'),e=>e.getStatus()===403);
  for(const action of ['resource','assign','package','bill','receipt','report','book','slots']) {
    await assert.rejects(call(action),e=>e.getStatus()===403);
  }
});

test('settlement rejects duplicate, pending, unfinished and mismatched payments',async()=>{
  const ready={status:'completed',payment_status:'pay_at_location',price_minor:'50000'};
  for(const change of [{payment_order_id:'existing'},{status:'scheduled'},{payment_status:'paid'},{payment_status:'pending'},{price_minor:'999'}]) {
    const call=desk(['appointment.manage','finance.read'],{...ready,...change});
    await assert.rejects(call('bill',{visit:first,method:'cash',total:'50000'}),e=>[400,409].includes(e.getStatus()));
  }
});
