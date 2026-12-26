import test from 'node:test';
import assert from 'node:assert/strict';
import { tsImport } from 'tsx/esm/api';
const { PlatformService } = await tsImport('../src/platform/platform.service.ts', import.meta.url);
const { validDocumentTypes } = await tsImport('../src/businesses/application-requirements.ts', import.meta.url);

test('document policy retains the ownership checks', () => {
  assert.equal(validDocumentTypes(['registration', 'owner_identity']), false);
  assert.equal(validDocumentTypes(['registration', 'owner_identity', 'owner_authority', 'address_proof']), true);
});

test('approval blocks rejected, replacement-pending and expired evidence, then issues activation', async () => {
  const documents = new Map([['identity', 'pending'], ['authority', 'pending']]);
  const writes = [];
  let status = 'pending_review';
  const client = {
    async query(sql, args = []) {
      if (sql.includes('FOR UPDATE OF b')) return { rows: [{ status, email: 'owner@example.test' }] };
      if (sql.includes('SELECT id FROM businesses')) return { rowCount: Number(status === 'pending_review') };
      if (sql.startsWith('UPDATE verification_documents')) {
        documents.set(args[0], args[2]);
        return { rowCount: 1 };
      }
      if (sql.includes('DISTINCT ON (doc_type)')) {
        assert.match(sql, /expires_on < CURRENT_DATE/);
        const rows = [...documents.values()].map((status) => ({ status }));
        return { rows, rowCount: rows.length };
      }
      if (sql.includes('UPDATE businesses')) {
        status = args[1];
        return { rows: [{ slug: 'test-studio', status }] };
      }
      if (sql.includes('SELECT host FROM business_domains')) return { rows: [], rowCount: 0 };
      if (sql.includes('SELECT m.status')) return { rows: [{ status: 'invited' }] };
      if (sql.startsWith('INSERT') || sql.startsWith('DELETE')) {
        writes.push(sql);
        return { rows: [], rowCount: 1 };
      }
      throw Error('Unexpected SQL: ' + sql);
    },
  };
  const service = new PlatformService({
    withUserTransaction: (_user, callback) => callback(client),
  }, { writeAuditLog: async () => {} });
  const approve = () => service.decideApplication('admin', 'studio', 'approved');
  await assert.rejects(approve, /Verify the latest document/);
  await assert.rejects(service.reviewDocument('admin', 'studio', 'identity', 'rejected'), /rejection reason/);
  await service.reviewDocument('admin', 'studio', 'identity', 'rejected', 'Replace the unreadable copy');
  await service.decideApplication('admin', 'studio', 'rejected', 'Replace the unreadable copy');
  assert.equal(status, 'rejected');
  status = 'pending_review';
  documents.set('identity', 'pending');
  await assert.rejects(approve, /Verify the latest document/);
  await service.reviewDocument('admin', 'studio', 'identity', 'approved');
  documents.set('authority', 'expired');
  await assert.rejects(approve, /Verify the latest document/);
  await service.reviewDocument('admin', 'studio', 'authority', 'approved');
  const result = await approve();
  assert.equal(result.status, 'approved');
  assert.match(result.activationUrl, /\/business\/activate\?slug=test-studio#/);
  assert.ok(writes.some((sql) => sql.includes('INSERT INTO owner_activations')));
});


const { BusinessesService } = await tsImport('../src/businesses/businesses.service.ts', import.meta.url);

test('owner submits all rejected replacements in one review cycle', async () => {
  const writes = [];
  const client = { async query(sql, args) {
    if (sql.includes('FOR UPDATE')) return { rowCount: 1 };
    if (sql.includes('DISTINCT ON')) return { rows: [
      { doc_type: 'registration', status: 'rejected' },
      { doc_type: 'owner_identity', status: 'rejected' },
    ] };
    writes.push({ sql, args });
    return { rowCount: 1 };
  } };
  const service = new BusinessesService({
    withServiceTransaction: (callback) => callback(client),
  }, { writeAuditLog: async () => {} });
  const pdf = Buffer.from('%PDF-1.4').toString('base64');
  const body = { id: 'studio', note: 'Updated copies', documents: { registration: pdf } };
  await assert.rejects(service.revise('owner', body), /Replace every document/);
  assert.equal(writes.length, 0);
  await service.revise('owner', { ...body, documents: { ...body.documents, owner_identity: pdf } });
  assert.equal(writes.filter(({ sql }) => sql.includes('INSERT INTO verification_documents')).length, 2);
  assert.equal(writes.filter(({ sql }) => sql.includes("status='pending_review'")).length, 1);
  assert.equal(writes.filter(({ sql }) => sql.includes('application.resubmitted')).length, 1);
});

test('activation recovery requires the invited owner of an approved workspace', async () => {
  let eligible = false;
  const writes = [];
  const service = new BusinessesService({
    withServiceTransaction: (callback) => callback({
      async query(sql, args) {
        if (sql.includes('FOR UPDATE')) {
          assert.match(sql, /owner_user_id=\$2/);
          assert.match(sql, /status='approved'/);
          assert.match(sql, /m.status='invited'/);
          return eligible && args[1] === 'owner'
            ? { rowCount: 1, rows: [{ slug: 'test-studio' }] }
            : { rowCount: 0 };
        }
        writes.push(args);
        return { rowCount: 1 };
      },
    }),
  });
  await assert.rejects(service.ownerActivation('owner', 'studio'), /unavailable/);
  eligible = true;
  await assert.rejects(service.ownerActivation('other', 'studio'), /unavailable/);
  assert.equal(writes.length, 0);
  const { path } = await service.ownerActivation('owner', 'studio');
  assert.match(path, /^\/business\/activate\?slug=test-studio#/);
  assert.equal(writes.length, 1);
  assert.equal(writes[0][1].length, 32);
});
