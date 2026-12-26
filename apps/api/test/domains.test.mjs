import test from 'node:test';
import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';
const { DomainsService } = await tsImport('../src/domains/domains.service.ts', import.meta.url);

test('certificate approval and activation require a verified tenant and trusted TLS edge', async (t) => {
  const enabled = process.env.CUSTOM_DOMAIN_TLS_ENABLED;
  const proof = process.env.CUSTOM_DOMAIN_EDGE_SECRET;
  process.env.CUSTOM_DOMAIN_TLS_ENABLED = 'true';
  process.env.CUSTOM_DOMAIN_EDGE_SECRET = 'test-only-caddy-edge-proof-for-verification';
  t.after(() => {
    if (enabled === undefined) delete process.env.CUSTOM_DOMAIN_TLS_ENABLED;
    else process.env.CUSTOM_DOMAIN_TLS_ENABLED = enabled;
    if (proof === undefined) delete process.env.CUSTOM_DOMAIN_EDGE_SECRET;
    else process.env.CUSTOM_DOMAIN_EDGE_SECRET = proof;
  });
  let verified = false;
  let active = false;
  const domain = { business_id: 'tenant', slug: 'clinic', host: 'book.example.test', kind: 'custom' };
  const client = { async query(sql) {
    if (sql.startsWith('SELECT 1')) {
      assert.match(sql, /bd.verified_at IS NOT NULL/);
      assert.match(sql, /b.status='approved'/);
      return { rowCount: verified ? 1 : 0 };
    }
    if (sql.startsWith('UPDATE')) {
      assert.match(sql, /bd.kind='custom'/);
      assert.match(sql, /bd.verified_at IS NOT NULL/);
      active = verified;
      return { rowCount: active ? 1 : 0 };
    }
    return { rows: active ? [domain] : [] };
  } };
  const service = new DomainsService({ withServiceTransaction: (callback) => callback(client) });
  await assert.rejects(service.allowCertificate(domain.host));
  verified = true;
  assert.deepEqual(await service.allowCertificate(domain.host), { allowed: true });
  await assert.rejects(service.resolveHost(domain.host, 'untrusted'));
  assert.equal(active, false);
  assert.equal((await service.resolveHost(domain.host, process.env.CUSTOM_DOMAIN_EDGE_SECRET)).slug, 'clinic');
  assert.equal(active, true);
});

