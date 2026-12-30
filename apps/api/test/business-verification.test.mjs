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

test('admin document request sends an owner sign-in link and preserves it when email fails', async (t) => {
  const keys = ['RESEND_API_KEY','INVITATION_FROM','ONBOARDING_EMAIL_PROVIDER'];
  const previous = keys.map((key) => process.env[key]);
  process.env.ONBOARDING_EMAIL_PROVIDER = 'resend';
  process.env.RESEND_API_KEY = 'synthetic-test-key';
  process.env.INVITATION_FROM = 'turno@example.invalid';
  t.after(() => keys.forEach((key,index) => {
    if (previous[index] === undefined) delete process.env[key];
    else process.env[key] = previous[index];
  }));
  const fetch = t.mock.method(globalThis,'fetch',async (endpoint, options) => {
    assert.equal(endpoint,'https://api.resend.com/emails');
    const sent = JSON.parse(options.body);
    assert.deepEqual(sent.to,['owner@example.invalid']);
    assert.match(sent.text,/Sign in with your verified business email/);
    assert.match(sent.text,/\/business\/onboarding\/case-id/);
    assert.match(sent.text,/Please attach your registration/);
    return new Response(null,{status:200});
  });
  const client = {query:async (sql,args) => {
    assert.match(sql,/status='draft'/);
    assert.deepEqual(args,['case-id','Please attach your registration']);
    return {rows:[{name:'Test salon',email:'owner@example.invalid'}]};
  }};
  const service = new PlatformService({withUserTransaction:async (_actor, operation) => operation(client)}, {writeAuditLog:async () => {}});
  assert.equal((await service.requestBusinessDetails('admin','case-id','Please attach your registration')).delivery,'sent');
  assert.equal(fetch.mock.callCount(),1);
  fetch.mock.mockImplementation(async () => new Response(null,{status:503}));
  const fallback = await service.requestBusinessDetails('admin','case-id','Please attach your registration');
  assert.equal(fallback.delivery,'manual');
  assert.equal(new URL(fallback.link).pathname,'/business/onboarding/case-id');
});


test('Gmail mode sends both admin emails through the authenticated sender', async (t) => {
  const { createRequire } = await import('node:module');
  const require = createRequire(import.meta.url);
  const nodemailer = require('nodemailer');
  const { PlatformService } = require('../dist/platform/platform.service.js');
  const config = { ONBOARDING_EMAIL_PROVIDER:'gmail',GMAIL_SMTP_USER:'sender@example.invalid',GMAIL_SMTP_APP_PASSWORD:'fixture app password' };
  const previous = Object.fromEntries(Object.keys(config).map((key) => [key,process.env[key]]));
  Object.assign(process.env,config);
  t.after(() => {
    for (const [key,value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key]; else process.env[key] = value;
    }
  });
  const messages = [];
  const transport = t.mock.method(nodemailer,'createTransport',(options) => {
    assert.equal(options.host,'smtp.gmail.com');
    assert.equal(options.secure,true);
    assert.equal(options.auth.pass,'fixtureapppassword');
    return { sendMail:async (message) => {
      messages.push(message);
      return { accepted:[message.to],rejected:[] };
    }};
  });
  const owner = 'owner@example.invalid';
  const client = { async query(sql) {
    if (sql.includes('RETURNING b.name,u.email')) return { rows:[{ name:'Test salon',email:owner }] };
    if (sql.includes('FOR UPDATE OF b')) return { rows:[{ status:'pending_review',email:owner }] };
    if (sql.includes('DISTINCT ON (doc_type)')) return { rows:[{ status:'approved' }],rowCount:1 };
    if (sql.includes('UPDATE businesses')) return { rows:[{ slug:'test-studio',status:'approved' }] };
    if (sql.includes('SELECT m.status')) return { rows:[{ status:'invited' }] };
    if (sql.includes('SELECT host FROM business_domains') || sql.startsWith('INSERT')) return { rows:[],rowCount:0 };
    throw Error('Unexpected SQL: ' + sql);
  }};
  const service = new PlatformService({withUserTransaction:(_actor,run)=>run(client)}, {writeAuditLog:async()=>{}});
  assert.equal((await service.requestBusinessDetails('admin','studio','Attach your business documents')).delivery,'sent');
  assert.equal((await service.decideApplication('admin','studio','approved')).delivery,'sent');
  assert.equal(transport.mock.callCount(),2);
  for (const message of messages) {
    assert.equal(message.to,owner);
    assert.deepEqual(message.from,{name:'Turno',address:config.GMAIL_SMTP_USER});
  }
  assert.match(messages[0].text,/\/business\/onboarding\/studio/);
  assert.match(messages[1].text,/\/business\/activate\?slug=test-studio#/);
});
