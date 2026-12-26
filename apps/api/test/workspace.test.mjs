import test from 'node:test';
import assert from 'node:assert/strict';
import { AppointmentsService } from '../dist/appointments/appointments.service.js';

test('a stale workspace action cannot overwrite a newer appointment status', async () => {
  const client = {
    async query(sql, params) {
      assert.match(sql, /FOR UPDATE/);
      assert.deepEqual(params, ['booking', 'business']);
      return { rows: [{ status: 'completed' }] };
    },
  };
  const service = new AppointmentsService(
    { withUserTransaction: (_, run) => run(client) },
    { hasPermissions: async () => true },
  );
  await assert.rejects(
    service.transitionByStaff('owner', 'business', 'booking', 'checked_in', undefined, 'scheduled'),
    error => error.getStatus() === 409,
  );
});
