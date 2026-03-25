const http = require('http');
const assert = require('assert');

function req(options, body) {
  return new Promise((resolve, reject) => {
    const r = http.request(options, (res) => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', (c) => (data += c));
      res.on('end', () => resolve({ res, body: data }));
    });
    r.on('error', reject);
    if (body) r.write(body);
    r.end();
  });
}

(async () => {
  try {
    console.log('Checking /api/health');
    let r = await req({ hostname: 'localhost', port: 3000, path: '/api/health', method: 'GET' });
    assert.strictEqual(r.res.statusCode, 200);
    console.log('OK /api/health');

    console.log('Fetching competitions');
    r = await req({ hostname: 'localhost', port: 3000, path: '/api/competitions', method: 'GET' });
    assert.strictEqual(r.res.statusCode, 200);
    const comps = JSON.parse(r.body);
    console.log('Competitions:', comps.length);

    console.log('Logging in as admin (seeded)');
    const loginBody = JSON.stringify({ email: 'admin@bjj.local', password: 'adminpass' });
    r = await req(
      {
        hostname: 'localhost',
        port: 3000,
        path: '/api/login',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(loginBody),
        },
      },
      loginBody
    );
    assert.strictEqual(r.res.statusCode, 200);
    const login = JSON.parse(r.body);
    assert.ok(login.token, 'token expected');
    console.log('Admin token acquired');

    console.log('Listing admin registrations with pagination (expected 200)');
    r = await req({
      hostname: 'localhost',
      port: 3000,
      path: '/api/admin/registrations?page=1&limit=5',
      method: 'GET',
      headers: { Authorization: 'Bearer ' + login.token },
    });
    assert.strictEqual(r.res.statusCode, 200);
    const list = JSON.parse(r.body);
    assert.ok(typeof list.total === 'number');
    assert.ok(Array.isArray(list.rows));
    console.log('Admin endpoint OK — total:', list.total, 'rows:', list.rows.length);

    console.log('All smoke tests passed');
    process.exit(0);
  } catch (err) {
    console.error('Test failed:', err && err.message ? err.message : err);
    process.exit(2);
  }
})();
