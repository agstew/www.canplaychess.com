'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { ObjectId } = require('mongodb');
const sharp = require('sharp');
const { createApp } = require('./app');

function collection() {
  const records = [];
  const findRecord = query => records.find(record => record._id.equals(query._id));
  return {
    records,
    async insertOne(record) { record._id = new ObjectId(); records.push(record); },
    find() {
      return {
        sort() { return this; },
        skip(count) { this.offset = count; return this; },
        limit(count) { this.count = count; return this; },
        async toArray() {
          return records.slice().reverse().slice(this.offset, this.offset + this.count).map(({ photo, ...record }) => record);
        }
      };
    },
    async findOne(query) { return findRecord(query); },
    async updateOne(query, update) {
      const record = findRecord(query);
      if (!record) return { matchedCount: 0 };
      Object.assign(record, update.$set);
      return { matchedCount: 1 };
    },
    async deleteOne(query) {
      const index = records.findIndex(record => record._id.equals(query._id));
      if (index < 0) return { deletedCount: 0 };
      records.splice(index, 1);
      return { deletedCount: 1 };
    }
  };
}

test('owner can review and delete a private application photo', async t => {
  const records = collection();
  const origin = 'http://localhost:3000';
  const key = 'x'.repeat(48);
  const app = createApp({ applications: records, adminKey: key, origin, secureCookies: false });
  const server = app.listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  t.after(() => new Promise(resolve => server.close(resolve)));
  const url = `http://127.0.0.1:${server.address().port}`;
  const request = (path, options = {}) => fetch(`${url}${path}`, options);
  const photo = await sharp({ create: { width: 2, height: 2, channels: 3, background: '#ffffff' } }).png().toBuffer();
  function form(bytes, name = 'Member') {
    const data = new FormData();
    data.set('name', name);
    data.set('email', 'member@example.com');
    data.set('photo', new Blob([bytes], { type: 'image/png' }), 'photo.png');
    return data;
  }

  assert.equal((await request('/api/admin/applications')).status, 401);
  assert.equal((await request('/api/applications', { method: 'POST', headers: { origin: 'https://other.invalid' }, body: form(photo) })).status, 403);
  assert.equal((await request('/api/applications', { method: 'POST', headers: { origin }, body: form(Buffer.from('not an image')) })).status, 400);
  assert.equal((await request('/api/applications', { method: 'POST', headers: { origin }, body: form(photo.subarray(0, 8)) })).status, 400);
  assert.equal((await request('/api/applications', { method: 'POST', headers: { origin }, body: form(photo, ' ') })).status, 400);
  assert.equal((await request('/api/applications', { method: 'POST', headers: { origin }, body: form(Buffer.alloc(5 * 1024 * 1024 + 1)) })).status, 400);
  assert.equal((await request('/api/applications', { method: 'POST', headers: { origin }, body: form(photo) })).status, 201);
  assert.equal(records.records[0].status, 'pending');
  const id = records.records[0]._id.toHexString();
  assert.equal((await request(`/api/admin/applications/${id}/photo`)).status, 401);

  const wrongLogin = await request('/api/admin/login', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ key: 'wrong' })
  });
  assert.equal(wrongLogin.status, 401);
  const login = await request('/api/admin/login', {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ key })
  });
  assert.equal(login.status, 200);
  const cookie = login.headers.get('set-cookie').split(';')[0];
  assert.match(login.headers.get('set-cookie'), /HttpOnly/);
  assert.match(login.headers.get('set-cookie'), /SameSite=Strict/);
  const listing = await request('/api/admin/applications', { headers: { cookie } });
  const data = await listing.json();
  assert.equal(data.applications[0].name, 'Member');
  assert.equal(data.applications[0].photo, undefined);
  const download = await request(`/api/admin/applications/${id}/photo`, { headers: { cookie } });
  assert.match(download.headers.get('content-disposition'), /attachment/);
  const downloaded = Buffer.from(await download.arrayBuffer());
  assert.equal((await sharp(downloaded).metadata()).format, 'png');

  const headers = { origin, cookie, 'content-type': 'application/json' };
  assert.equal((await request(`/api/admin/applications/${id}`, { method: 'PATCH', headers: { ...headers, origin: 'https://other.invalid' }, body: JSON.stringify({ status: 'approved' }) })).status, 403);
  assert.equal((await request(`/api/admin/applications/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ status: 'pending' }) })).status, 400);
  assert.equal((await request(`/api/admin/applications/${id}`, { method: 'PATCH', headers, body: JSON.stringify({ status: 'approved' }) })).status, 200);
  assert.equal(records.records[0].status, 'approved');
  assert.equal((await request(`/api/admin/applications/${id}`, { method: 'DELETE', headers })).status, 200);
  assert.equal(records.records.length, 0);
  assert.equal((await request('/api/admin/logout', { method: 'POST', headers })).status, 200);
  assert.equal((await request('/api/admin/applications', { headers: { cookie } })).status, 401);
});

test('rejects unsafe configuration', () => {
  const options = { applications: collection(), adminKey: 'x'.repeat(40) };
  assert.throws(() => createApp({ ...options, origin: 'http://public.example', secureCookies: false }), /localhost/);
  assert.throws(() => createApp({ ...options, origin: 'http://localhost:3000', adminKey: 'short', secureCookies: false }), /ADMIN_KEY/);
});
