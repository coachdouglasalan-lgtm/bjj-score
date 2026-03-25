(async () => {
  const base = 'http://localhost:3000';
  const log = (...a) => console.log('[test-payments]', ...a);
  try {
    log('checking /api/health');
    let res = await fetch(base + '/api/health');
    console.log(await res.json());

    log('creating athlete');
    res = await fetch(base + '/api/athletes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        firstName: 'Test',
        lastName: 'User',
        dob: '1990-01-01',
        belt: 'blue',
        school: 'TestGym',
      }),
    });
    const athlete = await res.json();
    log('athlete', athlete);

    log('logging in as admin to obtain token');
    res = await fetch(base + '/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'admin@bjj.local', password: 'adminpass' }),
    });
    const login = await res.json();
    const token = login.token;
    if (!token) {
      log('admin login failed', login);
      process.exit(1);
    }

    log('creating registration');
    // pick first competition
    res = await fetch(base + '/api/competitions');
    const comps = await res.json();
    const compId = comps && comps[0] && comps[0].id;
    if (!compId) {
      log('no competition found, aborting');
      process.exit(1);
    }
    res = await fetch(base + '/api/registrations', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({
        athleteId: athlete.id,
        competitionId: compId,
        category: 'Adulto',
        weight: '82',
        division: 'Adulto',
      }),
    });
    const reg = await res.json();
    log('registration', reg);

    log('creating payment (offline) via /api/payments/create');
    res = await fetch(base + '/api/payments/create', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({
        registrationId: reg.id,
        amount: '50.00',
        currency: 'BRL',
        method: 'offline',
      }),
    });
    const ct = res.headers.get('content-type') || '';
    let pay;
    if (ct.includes('application/json')) {
      pay = await res.json();
    } else {
      const txt = await res.text();
      log('unexpected non-json response for payment create:', txt.slice(0, 1000));
      throw new Error('non-json response');
    }
    log('payment created', pay);

    log('confirming payment via /api/payments/confirm');
    res = await fetch(base + '/api/payments/confirm', {
      method: 'POST',
      headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify({ paymentId: pay.paymentId, transactionRef: 'TEST_TXN_123' }),
    });
    const conf = await res.json();
    log('payment confirmed', conf);

    log('fetch admin payments (will likely require admin auth) -- skipped');
    log('done');
  } catch (e) {
    console.error('[test-payments] error', e);
    process.exit(1);
  }
})();
