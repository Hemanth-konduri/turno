import assert from 'node:assert/strict';
import test from 'node:test';
import { ClinicController, clinicDate } from '../dist/businesses/clinic.controller.js';
import { requestScope } from '../dist/auth/request-scope.js';

const business = 'b1000000-0000-0000-0000-000000000001';
const branch = '5442d8fc-a9b5-5f06-a9b3-db49d8067cbe';
const doctor = '92436859-2a07-54a3-8230-74107808725c';
const visit = '6b372a14-e8f3-5468-aecc-c8fd52f62aa9';
const user = { userId: '10000000-0000-0000-0000-000000000001' };

function clinic(permissions, own = [], status = 'in_progress') {
  const audit = [];
  const writes = [];
  const client = {
    async query(sql, params) {
      if (sql.includes('role_permissions')) {
        assert.deepEqual(params, [business, branch, user.userId]);
        return { rows: [{ permissions, own, owner: false, timezone: 'Asia/Kolkata' }] };
      }
      if (sql.includes('FROM appointments')) {
        assert.deepEqual(params, [business, branch, visit]);
        return { rows: [{provider_id: doctor, status}] };
      }
      if (sql.includes('INSERT INTO appointment_events')) {
        writes.push(params);
        return { rowCount: 1 };
      }
      if (sql.includes('FROM appointment_events')) return { rows: [] };
      if (sql.includes('FROM provider_profiles')) return { rowCount: 1 };
      throw new Error(sql);
    }
  };
  const controller = new ClinicController(
    { withUserTransaction: (_, execute) => execute(client) },
    { writeAuditLog: (_, value) => audit.push(value) },
  );
  const call = (action, fields = {}) => requestScope.run(
    {scope:'business',businessId:business},
    () => controller.handle(user, business, {branch, action, visit, doctor, ...fields}),
  );
  return {call, audit, writes, controller};
}

test('clinic date validation rejects impossible and ambiguous dates', () => {
  for (const value of ['2026-02-29','2026-00-12','05/06/2026','2026-13-31']) {
    assert.throws(()=>clinicDate(value));
  }
  assert.equal(clinicDate('2028-02-29'),'2028-02-29');
});

test('clinic operations require a matching business session', () => {
  const {controller} = clinic([]);
  for (const scope of [{scope:'customer'}, {scope:'business',businessId:'other'}]) {
    assert.throws(()=>requestScope.run(scope,()=>controller.handle(user,business,{branch,action:'access'})),e=>e.getStatus()===403);
  }
});

test('receptionists cannot read consultation notes or reports', async () => {
  const {call} = clinic(['appointment.manage','appointment.read','customer.read']);
  assert.equal((await call('access')).reception,true);
  for (const action of ['notes','addNote','report','schedule']) {
    await assert.rejects(call(action), e=>e.getStatus()===403);
  }
});

test('notes require an assigned clinician and a started consultation', async () => {
  const permissions=['customer.sensitive_read','appointment.read_own'];
  await assert.rejects(clinic(permissions,[branch]).call('notes'),e=>e.getStatus()===403);
  await assert.rejects(clinic(permissions,[doctor],'scheduled').call('addNote',{note:'Example'}),/Start the consultation/);
  const {call,writes,audit}=clinic(permissions,[doctor]);
  await call('addNote',{note:'Example',followUp:'2027-01-01'});
  assert.equal(writes[0][3].note,'Example');
  assert.equal(audit[0].entityId,visit);
  assert.ok(!JSON.stringify(audit).includes('Example'));
});

test('clinic reports reject invalid ranges and shifts reject reversed hours', async () => {
  const {call}=clinic(['report.read','schedule.manage']);
  await assert.rejects(call('report',{from:'2026-01-03',to:'2026-01-01'}),/range/);
  await assert.rejects(call('rule',{weekday:'1',start:'15:00',end:'09:00',reserve:'0',minutes:'30'}),/shift/);
});
