import test from 'node:test';
import assert from 'node:assert/strict';
import { QueuesService } from '../dist/queues/queues.service.js';

function desk({status='open', current=null, entry='waiting', allowed=true}={}) {
  const writes=[];
  const client={
    async query(sql,args) {
      if (sql.includes('FROM queue_sessions qs') && sql.includes('FOR UPDATE')) {
        assert.equal(args[0],'business');
        return {rows:[{id:'session',branch_id:'assigned',status,now_serving_entry_id:current}]};
      }
      if (sql.includes('SELECT id, queue_session_id, status, appointment_id')) {
        return {rows:[{id:'token',queue_session_id:'session',status:entry,appointment_id:null}]};
      }
      if (sql.startsWith('UPDATE') || sql.startsWith('INSERT')) {
        writes.push(sql);
        return {rows:[]};
      }
      throw new Error('Unexpected query '+sql);
    },
  };
  const api=new QueuesService({withUserTransaction:(_,fn)=>fn(client)},{
    hasPermissions:async(user,business,branch)=>{
      assert.equal(branch,'assigned');
      return allowed;
    },
  },null,{broadcastSessionSnapshot:async()=>{}});
  return {api,writes};
}

test('call next requires an open queue with no current token',async()=>{
  for(const opts of [{status:'paused'},{status:'closed'},{current:'another'}]) {
    const {api,writes}=desk(opts);
    await assert.rejects(api.callNext('user','business','session'),e=>e.getStatus()===409);
    assert.equal(writes.length,0);
  }
});

test('queue actions use the actual branch of the entry',async()=>{
  const {api,writes}=desk({allowed:false});
  await assert.rejects(api.transitionEntry('user','business','token','skipped'),e=>e.getStatus()===404);
  assert.equal(writes.length,0);
});

test('skipping and completing clear the serving display',async()=>{
  for(const [entry,next] of [['called','skipped'],['in_service','completed']]) {
    const {api,writes}=desk({entry,current:'token'});
    await api.transitionEntry('user','business','token',next);
    assert.ok(writes.some(sql=>sql.includes('now_serving_entry_id=NULL')));
  }
});

test('recall requires a skipped token and an available desk',async()=>{
  for(const opts of [{entry:'completed'},{entry:'skipped',current:'other'},{entry:'skipped',status:'paused'}]) {
    const {api,writes}=desk(opts);
    await assert.rejects(api.transitionEntry('user','business','token','called'),e=>e.getStatus()===409);
    assert.equal(writes.length,0);
  }
  const {api,writes}=desk({entry:'skipped'});
  await api.transitionEntry('user','business','token','called');
  assert.ok(writes.some(sql=>sql.includes('now_serving_entry_id = $1')));
});
