const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const JSZip = require('jszip');

// Never send test data to a provider or use the application's database.
const database = 'cv_test_' + randomUUID();
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/' + database;
process.env.OPENROUTER_API_KEY = '';
process.env.SMTP_HOST = '';
process.env.GMAIL_ENCRYPTION_KEY = require('node:crypto').randomBytes(32).toString('hex');
const app = require('./server');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { hashPassword } = require('./services/authService');
const Company = require('./models/Company');
const User = require('./models/User');
const { jobScreeningText } = require('./services/requirements');

test('Render needs a remote database and respects the Atlas database name', () => {
  const config = env => connectDB.databaseConfig({ RENDER: 'true', ...env });
  assert.throws(() => config({}), /MONGODB_URI/);
  assert.throws(() => config({ MONGODB_URI: 'mongodb+srv://user:passwordcluster.example.net/' }), /separator/);
  assert.throws(() => config({ MONGODB_URI: 'mongodb://localhost:27017/cvevolution' }), /localhost/);
  const uri = 'mongodb+srv://example.invalid/?retryWrites=true';
  assert.equal(config({ MONGO_URI: uri }).options.dbName, 'cvevolution');
  assert.equal(config({ MONGODB_URI: 'mongodb+srv://example.invalid/custom' }).options.dbName, undefined);
});

test('Render accepts the production Vercel origin and rejects lookalikes', t => {
  const trusted = require('./config/origin');
  const original = process.env;
  t.after(() => { process.env = original; });
  process.env = { ...original, FRONTEND_URL: 'https://example.org/', RENDER: 'true',
    RENDER_EXTERNAL_HOSTNAME: 'cv-screaning-implementation-s10y.onrender.com' };
  assert.ok(trusted('https://example.org'));
  assert.ok(trusted('https://cv-screaning-implementation.vercel.app'));
  assert.ok(!trusted('https://cv-screaning-implementation.vercel.app.example.org'));
});

test('screening keeps separate duties without repeating legacy descriptions', () => {
  assert.equal(jobScreeningText({ description: '<p>Build apps</p>', responsibilities: 'Build apps' }), 'Build apps');
  assert.equal(jobScreeningText({ description: 'Build apps', responsibilities: '<b>Review code</b>' }), 'Build apps\nReview code');
});

test('HR login, public application, persistent ranking and shortlist', async t => {
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    server.close();
    try {
      if (mongoose.connection.name === database) await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await once(server, 'listening');
  const api = 'http://127.0.0.1:' + server.address().port + '/api';
  assert.equal((await fetch(api + '/health')).status, 503);
  await connectDB();
  assert.equal(mongoose.connection.name, database);
  const password = randomUUID();
  await Company.create({ company_id: 'test', name: 'Test', status: 'active' });
  await User.create({ company_id: 'test', username: 'tester', role: 'hr', password_hash: await hashPassword(password) });

  let cookie = '';
  async function request(path, data, method = data ? 'POST' : 'GET') {
    const form = data instanceof FormData;
    const response = await fetch(api + path, {
      method,
      headers: form ? { cookie } : { cookie, 'Content-Type': 'application/json' },
      body: form ? data : JSON.stringify(data),
    });
    const result = await response.json();
    assert.ok(response.ok, path + ' ' + response.status + ' ' + result.message);
    if (path === '/auth/login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }

  assert.equal((await request('/health')).database, 'connected');
  await request('/auth/login', { username: 'tester', password });
  const account = '/owner/auth/account';
  const change = (body, session = cookie) => fetch(api + account, {
    method: 'PUT', headers: { cookie: session, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  assert.equal((await change({})).status, 401);
  const fields = [
    { key: 'candidate_name', label: 'Full name', type: 'text', required: true },
    { key: 'candidate_email', label: 'Email', type: 'email', required: true },
    { key: 'cv_file', label: 'CV', type: 'file', required: true },
  ];
  const job = {
    title: 'Mobile developer', description: 'Develop Android apps with Kotlin',
    responsibilities: '<p>Maintain apps</p>',
    required_skills: ['Kotlin', 'Android'],
    application_fields: fields,
  };
  const { job_id } = await request('/jobs', {
    ...job, application_fields: [...fields, { key: 'certificate_file', label: 'Certificate', type: 'file', required: true }],
  });
  await request('/jobs/' + job_id, job, 'PUT');
  const saved = await (await fetch(api + '/jobs/' + job_id)).json();
  assert.equal(saved.description, job.description);
  assert.equal(saved.responsibilities, job.responsibilities);
  assert.deepEqual(saved.application_fields, fields);
  const zip = new JSZip();
  zip.file('word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body><w:p><w:r><w:t>Test Candidate. Android developer with 3 years of Kotlin experience building mobile applications.</w:t></w:r></w:p></w:body>
  </w:document>`);
  const form = new FormData();
  form.set('candidate_name', 'Test Candidate');
  form.set('candidate_email', 'test@example.org');
  const docBytes = await zip.generateAsync({ type: 'nodebuffer' });
  form.set('cv_file', new Blob([docBytes]), 'test.docx');
  const { cv_id } = await request('/cvs/' + job_id + '/apply', form);
  try {
    const storedCV = await require('./models/CV').findOne({ cv_id });
    const url = api + '/documents/' + storedCV.documents.cv.filename;
    assert.equal((await fetch(url)).status, 401);
    const download = await fetch(url, { headers: { cookie } });
    assert.equal(download.status, 200);
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), docBytes);
    const job = '/jobs/' + job_id;
    const { ranking } = await request(job + '/ranking');
    assert.equal(ranking[0].cv_id, cv_id);
    assert.ok(Number.isFinite(ranking[0].score));
    assert.ok(ranking[0].scan_report.cv.matches.includes('Kotlin'));
    const path = '/cvs/' + job_id + '/candidates/' + cv_id + '/email';
    const mail = { subject: 'Interview', message: 'Are you available tomorrow?', to: 'other@example.org' };
    const post = (url, body, session = cookie) => fetch(api + url, {
      method: 'POST', headers: { cookie: session, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal((await post(path, mail, '')).status, 401);
    assert.equal((await post(path, mail)).status, 503);
    assert.equal((await post(path.replace(cv_id, 'missing'), mail)).status, 404);
    assert.equal((await post(path, { ...mail, subject: 'Hi\nBcc: other@example.org' })).status, 400);
    const sent = [];
    const sender = 'recruiting@example.org';
    const appPassword = 'abcd efgh ijkl mnop';
    t.mock.method(require('nodemailer'), 'createTransport', options => ({
      verify: async () => {
        if (options.auth.pass !== 'abcdefghijklmnop') throw Object.assign(new Error(), {code:'EAUTH'});
      },
      sendMail: async envelope => sent.push({ ...envelope, options }),
    }));
    const gmail = '/auth/gmail';
    await Company.create({ company_id: 'second', name: 'Another company', status: 'active' });
    const result = await request(gmail, { sender, appPassword, company_id: 'second' }, 'PUT');
    assert.deepEqual(result, { sender, available: true });
    const stored = await Company.findOne({ company_id: 'test' }).select('+gmail_secret');
    assert.ok(stored.gmail_secret && !stored.gmail_secret.includes('abcdefghijklmnop'));
    assert.equal((await Company.findOne({ company_id: 'test' })).gmail_secret, undefined);
    assert.equal((await Company.findOne({ company_id: 'second' })).gmail_sender, '');
    assert.equal((await request(job + '/ranking')).email_sender, sender);
    const failed = await fetch(api + gmail, {
      method: 'PUT', headers: {cookie, 'Content-Type':'application/json'},
      body: JSON.stringify({sender:'new@example.org',appPassword:'xxxxxxxxxxxxxxxx'}),
    });
    assert.equal(failed.status, 400);
    assert.deepEqual(await request(gmail), result);
    assert.equal((await post(path, {...mail,sender:'other@example.org'})).status, 409);
    await request(path, {...mail,sender});
    assert.equal(sent.length, 1);
    assert.equal(sent[0].options.host, 'smtp.gmail.com');
    assert.equal(sent[0].options.auth.user, sender);
    assert.equal(sent[0].options.auth.pass, 'abcdefghijklmnop');
    assert.equal(sent[0].from.address, sender);
    assert.equal(sent[0].to.address, 'test@example.org');
    assert.equal(sent[0].text, mail.message);
    await request(gmail, undefined, 'DELETE');
    assert.equal((await request(gmail)).sender, '');
    assert.equal((await Company.findOne({ company_id: 'test' }).select('+gmail_secret')).gmail_secret, undefined);
    assert.equal((await post(path, {...mail,sender})).status, 503);
    t.diagnostic('Local score ' + ranking[0].score + ' for ' + ranking[0].scan_report.cv.matches.join(', '));
    await request('/feedback', { job_id, cv_id, decision: 'shortlist' });
    assert.equal((await request(job + '/dashboard')).stats.shortlisted, 1);
  } finally {
    await request('/cvs/' + job_id + '/candidates/' + cv_id, undefined, 'DELETE');
  }

  assert.equal(await mongoose.connection.db.collection('uploads.files').countDocuments(), 0);
  const image = new FormData();
  const bytes = Buffer.from('89504e470d0a1a0a', 'hex');
  image.set('image', new Blob([bytes], { type: 'image/png' }), 'logo.png');
  const { brand_logo_url } = await request('/jobs/' + job_id + '/logo', image);
  const logo = await fetch(new URL(brand_logo_url, api));
  assert.equal(logo.headers.get('content-type'), 'image/png');
  assert.deepEqual(Buffer.from(await logo.arrayBuffer()), bytes);
  const apply = '/cvs/' + job_id + '/apply';
  const submit = (data) => fetch(api + apply, { method: 'POST', body: data });
  const missing = new FormData();
  missing.set('candidate_name', 'Test Candidate');
  missing.set('candidate_email', 'test@example.org');
  assert.equal((await submit(missing)).status, 400);

  const optional = fields.map(field => ({ ...field, required: false }));
  await request('/jobs/' + job_id, { ...job, application_fields: optional }, 'PUT');
  const invalid = new FormData();
  invalid.set('candidate_email', 'invalid');
  assert.equal((await submit(invalid)).status, 400);
  const anonymous = await request(apply, new FormData());
  assert.equal(anonymous.status, 'pending');
  const noEmail = await fetch(api + '/cvs/' + job_id + '/candidates/' + anonymous.cv_id + '/email', {
    method: 'POST', headers: { cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ subject: 'Hello', message: 'Interview invitation' }),
  });
  assert.equal(noEmail.status, 400);

  await request('/jobs/' + job_id, { ...job, application_fields: [] }, 'PUT');
  assert.deepEqual((await request('/jobs'))[0].application_fields, []);
  assert.deepEqual((await (await fetch(api + '/jobs/' + job_id)).json()).application_fields, []);
  const empty = await request(apply, new FormData());
  assert.equal(empty.status, 'pending');
  const { ranking } = await request('/jobs/' + job_id + '/ranking');
  assert.equal(ranking.length, 2);
  assert.notEqual(ranking[0].candidate_name, ranking[1].candidate_name);
  assert.ok(ranking.every(row => row.score === null));

  await User.create({ username: 'admin-one', role: 'owner', password_hash: await hashPassword(password) });
  const login = { username: 'admin-one', password };
  await request('/auth/login', login);
  const otherSession = cookie;
  await request('/auth/login', login);
  const updated = { username: 'admin-two', currentPassword: password };
  assert.equal((await change({...updated, currentPassword:'incorrect'})).status, 403);
  assert.equal((await change({...updated, username:'tester'})).status, 409);
  assert.equal((await change({...updated, newPassword:randomUUID()})).status, 400);
  assert.equal((await change(updated)).status, 200);
  for (const session of [cookie, otherSession]) {
    assert.equal((await fetch(api+'/owner/auth/me',{headers:{cookie:session}})).status, 401);
  }
  await request('/auth/login', { username: updated.username, password });
  const newPassword = randomUUID();
  assert.equal((await change({...updated, newPassword, confirmPassword:newPassword})).status, 200);
  const signedIn = await request('/auth/login', { username: updated.username, password: newPassword });
  assert.equal(signedIn.user.role, 'owner');
});
