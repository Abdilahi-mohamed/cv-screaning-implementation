const test = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { once } = require('node:events');
const JSZip = require('jszip');

// Never send test data to a provider or use the application's database.
const database = 'cv_test_' + randomUUID();
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/' + database;
process.env.OPENROUTER_API_KEY = '';
const app = require('./server');
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { hashPassword } = require('./services/authService');
const Company = require('./models/Company');
const User = require('./models/User');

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
      headers: form ? {} : { cookie, 'Content-Type': 'application/json' },
      body: form ? data : JSON.stringify(data),
    });
    const result = await response.json();
    assert.ok(response.ok, path + ' ' + response.status + ' ' + result.message);
    if (path === '/auth/login') cookie = response.headers.get('set-cookie').split(';')[0];
    return result;
  }

  assert.equal((await request('/health')).database, 'connected');
  await request('/auth/login', { username: 'tester', password });
  const { job_id } = await request('/jobs', {
    title: 'Mobile developer', description: 'Develop Android apps with Kotlin',
    required_skills: ['Kotlin', 'Android'],
    application_fields: [{ key: 'cv_file', label: 'CV', type: 'file', required: true }],
  });
  const zip = new JSZip();
  zip.file('word/document.xml', `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
    <w:body><w:p><w:r><w:t>Test Candidate. Android developer with 3 years of Kotlin experience building mobile applications.</w:t></w:r></w:p></w:body>
  </w:document>`);
  const form = new FormData();
  form.set('candidate_name', 'Test Candidate');
  form.set('candidate_email', 'test@example.org');
  form.set('cv_file', new Blob([await zip.generateAsync({ type: 'nodebuffer' })]), 'test.docx');
  const { cv_id } = await request('/cvs/' + job_id + '/apply', form);
  try {
    const job = '/jobs/' + job_id;
    const { ranking } = await request(job + '/ranking');
    assert.equal(ranking[0].cv_id, cv_id);
    assert.ok(Number.isFinite(ranking[0].score));
    assert.ok(ranking[0].scan_report.cv.matches.includes('Kotlin'));
    t.diagnostic('Local score ' + ranking[0].score + ' for ' + ranking[0].scan_report.cv.matches.join(', '));
    await request('/feedback', { job_id, cv_id, decision: 'shortlist' });
    assert.equal((await request(job + '/dashboard')).stats.shortlisted, 1);
  } finally {
    await request('/cvs/' + job_id + '/candidates/' + cv_id, undefined, 'DELETE');
  }
});
