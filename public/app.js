const e = React.createElement;
const { useState, useEffect } = React;

function App() {
  const [stripeKey, setStripeKey] = useState(
    localStorage.getItem('stripe_publishable') || window.STRIPE_PUBLISHABLE || ''
  );
  const [comps, setComps] = useState([]);
  const [selectedComp, setSelectedComp] = useState(null);
  const [message, setMessage] = useState('');
  const [token, setToken] = useState(localStorage.getItem('token') || null);
  const [me, setMe] = useState(null);

  useEffect(() => {
    fetch('/api/competitions')
      .then((r) => r.json())
      .then(setComps);
  }, []);

  useEffect(() => {
    if (token) {
      fetch('/api/me', { headers: { Authorization: 'Bearer ' + token } })
        .then((r) => r.json())
        .then(setMe)
        .catch(() => setMe(null));
    } else {
      setMe(null);
    }
  }, [token]);

  useEffect(() => {
    // sync publishable key to window for PaymentWidget
    if (stripeKey) {
      window.STRIPE_PUBLISHABLE = stripeKey;
      localStorage.setItem('stripe_publishable', stripeKey);
    } else {
      localStorage.removeItem('stripe_publishable');
      window.STRIPE_PUBLISHABLE = window.STRIPE_PUBLISHABLE || '';
    }
  }, [stripeKey]);

  function onRegister(ev) {
    ev.preventDefault();
    const form = ev.target;
    const data = Object.fromEntries(new FormData(form));
    // Client-side validation
    if (!data.firstName || !data.lastName) {
      setMessage('Nome e sobrenome são obrigatórios');
      return;
    }
    if (!data.competitionId) {
      setMessage('Selecione um campeonato');
      return;
    }
    // create athlete
    fetch('/api/athletes', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
      .then((r) => r.json())
      .then((a) => {
        const reg = {
          athleteId: a.id,
          competitionId: data.competitionId,
          category: data.category,
          weight: data.weight,
          division: data.division,
        };
        const headers = { 'content-type': 'application/json' };
        if (token) headers['Authorization'] = 'Bearer ' + token;
        return fetch('/api/registrations', { method: 'POST', headers, body: JSON.stringify(reg) });
      })
      .then((r) => r.json())
      .then((j) => {
        if (j.error) setMessage('Erro: ' + j.error);
        else {
          setMessage('Inscrição realizada!');
          form.reset();
        }
      })
      .catch((err) => setMessage('Erro: ' + (err.message || err)));
  }

  function handleLogin(ev) {
    ev.preventDefault();
    const data = Object.fromEntries(new FormData(ev.target));
    fetch('/api/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(data),
    })
      .then((r) => r.json())
      .then((j) => {
        if (j.token) {
          localStorage.setItem('token', j.token);
          setToken(j.token);
          setMessage('Logado com sucesso');
        } else if (j.error) {
          setMessage('Erro: ' + j.error);
        }
      })
      .catch((err) => setMessage('Erro: ' + err.message));
  }

  function handleLogout() {
    localStorage.removeItem('token');
    setToken(null);
    setMessage('Desconectado');
  }

  return e(
    'div',
    { className: 'container' },
    e('h1', null, 'Inscrições - Campeonatos de Jiu Jitsu'),
    e(
      'section',
      null,
      e('h2', null, 'Autenticação'),
      e(
        'div',
        { style: { marginTop: 8 } },
        e('label', null, 'Stripe Publishable Key (dev)'),
        e('input', {
          value: stripeKey,
          onChange: (ev) => setStripeKey(ev.target.value),
          placeholder: 'pk_test_...',
        }),
        e('button', { onClick: () => setStripeKey(''), style: { marginLeft: 8 } }, 'Limpar')
      ),
      me && me.user
        ? e(
            'div',
            null,
            e('p', null, `Logado como: ${me.user.email} (${me.user.role})`),
            e('button', { onClick: handleLogout }, 'Logout')
          )
        : e(
            'form',
            { onSubmit: handleLogin },
            e(
              'div',
              null,
              e('label', null, 'Email'),
              e('input', { name: 'email', type: 'email', required: true })
            ),
            e(
              'div',
              null,
              e('label', null, 'Senha'),
              e('input', { name: 'password', type: 'password', required: true })
            ),
            e('div', null, e('button', { type: 'submit' }, 'Login'))
          ),
      e(
        'p',
        null,
        'Ou crie uma conta preenchendo o formulário de inscrição: seu perfil será criado automaticamente.'
      )
    ),
    e(
      'section',
      null,
      e('h2', null, 'Campeonatos Disponíveis'),
      e(
        'ul',
        null,
        comps.map((c) => e('li', { key: c.id }, `${c.name} — ${c.date} — ${c.location}`))
      )
    ),
    me && me.user && me.user.role === 'admin' && e(AdminPanel, { comps, token }),
    e(
      'section',
      null,
      e('h2', null, 'Formulário de Inscrição'),
      e(
        'form',
        { onSubmit: onRegister },
        e('div', null, e('label', null, 'Nome'), e('input', { name: 'firstName', required: true })),
        e(
          'div',
          null,
          e('label', null, 'Sobrenome'),
          e('input', { name: 'lastName', required: true })
        ),
        e(
          'div',
          null,
          e('label', null, 'Data de Nascimento'),
          e('input', { name: 'dob', type: 'date' })
        ),
        e('div', null, e('label', null, 'Graduação'), e('input', { name: 'belt' })),
        e('div', null, e('label', null, 'Escola'), e('input', { name: 'school' })),
        e('div', null, e('label', null, 'Endereço'), e('input', { name: 'address' })),
        e('div', null, e('label', null, 'Cidade'), e('input', { name: 'city' })),
        e('div', null, e('label', null, 'Estado'), e('input', { name: 'state' })),
        e('div', null, e('label', null, 'País'), e('input', { name: 'country' })),
        e(
          'div',
          null,
          e('label', null, 'Campeonato'),
          e(
            'select',
            { name: 'competitionId', required: true },
            e('option', { value: '' }, 'Selecione...'),
            comps.map((c) => e('option', { key: c.id, value: c.id }, c.name))
          )
        ),
        e('div', null, e('label', null, 'Categoria'), e('input', { name: 'category' })),
        e('div', null, e('label', null, 'Peso'), e('input', { name: 'weight' })),
        e('div', null, e('label', null, 'Divisão'), e('input', { name: 'division' })),
        e('div', null, e('button', { type: 'submit' }, 'Inscrever'))
      ),
      message && e('p', { className: 'message' }, message)
    ),
    // Stripe payment UI
    e(
      'section',
      { style: { marginTop: 20 } },
      e('h2', null, 'Pagamento de Inscrição (Stripe)'),
      token ? e(PaymentWidget, { token }) : e('p', null, 'Faça login para pagar inscrições.')
    ),
    e(
      'section',
      null,
      e('h2', null, 'Atletas Inscritos (selecionar campeonato)'),
      e(
        'div',
        null,
        e(
          'select',
          { onChange: (ev) => setSelectedComp(ev.target.value) },
          e('option', { value: '' }, 'Selecione campeonato'),
          comps.map((c) => e('option', { key: c.id, value: c.id }, c.name))
        ),
        selectedComp && e(RegistrationsList, { competitionId: selectedComp })
      )
    )
  );
}

function RegistrationsList({ competitionId }) {
  const [rows, setRows] = useState([]);
  useEffect(() => {
    fetch(`/api/registrations?competitionId=${competitionId}`)
      .then((r) => r.json())
      .then(setRows);
  }, [competitionId]);
  return React.createElement(
    'div',
    null,
    rows.length === 0
      ? React.createElement('p', null, 'Nenhuma inscrição ainda.')
      : React.createElement(
          'ul',
          null,
          rows.map((r) =>
            React.createElement(
              'li',
              { key: r.regId },
              `${r.firstName} ${r.lastName} — ${r.category} — ${r.school || '—'}`
            )
          )
        )
  );
}

function AdminPanel({ comps, token }) {
  const [filters, setFilters] = useState({ competitionId: '', category: '', school: '' });
  const [rows, setRows] = useState([]);
  const [message, setMessage] = useState('');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);

  function fetchList(p = page) {
    const qs = new URLSearchParams();
    if (filters.competitionId) qs.set('competitionId', filters.competitionId);
    if (filters.category) qs.set('category', filters.category);
    if (filters.school) qs.set('school', filters.school);
    qs.set('page', p);
    qs.set('limit', limit);
    fetch('/api/admin/registrations?' + qs.toString(), {
      headers: { Authorization: 'Bearer ' + token },
    })
      .then((r) => r.json())
      .then((j) => {
        if (j.error) setMessage('Erro: ' + j.error);
        else {
          setRows(j.rows || j);
          setTotal(j.total || 0);
          setPage(j.page || p);
          setMessage('');
        }
      })
      .catch((err) => setMessage('Erro: ' + err.message));
  }

  function downloadCSV() {
    const qs = new URLSearchParams();
    if (filters.competitionId) qs.set('competitionId', filters.competitionId);
    if (filters.category) qs.set('category', filters.category);
    if (filters.school) qs.set('school', filters.school);
    qs.set('page', page);
    qs.set('limit', limit);
    const url = '/api/admin/registrations.csv?' + qs.toString();
    window.open(url, '_blank');
  }

  return e(
    'section',
    { className: 'admin-panel' },
    e('h2', null, 'Painel Admin — Inscrições'),
    e(
      'div',
      null,
      e('label', null, 'Campeonato'),
      e(
        'select',
        {
          value: filters.competitionId,
          onChange: (ev) => setFilters({ ...filters, competitionId: ev.target.value }),
        },
        e('option', { value: '' }, 'Todos'),
        comps.map((c) => e('option', { key: c.id, value: c.id }, c.name))
      )
    ),
    e(
      'div',
      null,
      e('label', null, 'Categoria'),
      e('input', {
        value: filters.category,
        onChange: (ev) => setFilters({ ...filters, category: ev.target.value }),
      })
    ),
    e(
      'div',
      null,
      e('label', null, 'Escola'),
      e('input', {
        value: filters.school,
        onChange: (ev) => setFilters({ ...filters, school: ev.target.value }),
      })
    ),
    e(
      'div',
      null,
      e('button', { onClick: fetchList }, 'Filtrar'),
      e('button', { onClick: downloadCSV, style: { marginLeft: 8 } }, 'Exportar CSV')
    ),
    message && e('p', { className: 'message' }, message),
    e(
      'div',
      null,
      rows.length === 0
        ? e('p', null, 'Nenhuma inscrição encontrada.')
        : e(
            'div',
            null,
            e(
              'table',
              { border: 1, cellPadding: 4, style: { width: '100%', marginTop: 8 } },
              e(
                'thead',
                null,
                e(
                  'tr',
                  null,
                  e('th', null, 'Nome'),
                  e('th', null, 'Escola'),
                  e('th', null, 'Categoria'),
                  e('th', null, 'Peso'),
                  e('th', null, 'Competição'),
                  e('th', null, 'Data')
                )
              ),
              e(
                'tbody',
                null,
                rows.map((r) =>
                  e(
                    'tr',
                    { key: r.regId },
                    e('td', null, `${r.firstName} ${r.lastName}`),
                    e('td', null, r.school || ''),
                    e('td', null, r.category || ''),
                    e('td', null, r.weight || ''),
                    e('td', null, r.competitionName || ''),
                    e('td', null, new Date(r.createdAt).toLocaleString())
                  )
                )
              )
            ),
            e(
              'div',
              { style: { marginTop: 8, display: 'flex', alignItems: 'center', gap: 8 } },
              e(
                'button',
                {
                  onClick: () => {
                    if (page > 1) fetchList(page - 1);
                  },
                },
                'Anterior'
              ),
              e('span', null, `Página ${page} — ${total} resultados`),
              e(
                'button',
                {
                  onClick: () => {
                    const maxPage = Math.max(1, Math.ceil(total / limit));
                    if (page < maxPage) fetchList(page + 1);
                  },
                },
                'Próxima'
              ),
              e(
                'label',
                null,
                'Por página',
                e(
                  'select',
                  {
                    value: limit,
                    onChange: (ev) => {
                      setLimit(parseInt(ev.target.value, 10));
                      setPage(1);
                    },
                  },
                  e('option', { value: 5 }, '5'),
                  e('option', { value: 10 }, '10'),
                  e('option', { value: 20 }, '20')
                )
              ),
              e('button', { onClick: downloadCSV }, 'Exportar CSV')
            )
          )
    ),
    // Payments admin (separate section)
    e(
      'section',
      { style: { marginTop: 20 } },
      e('h3', null, 'Pagamentos'),
      e(
        'div',
        null,
        e('label', null, 'Status'),
        e(
          'select',
          {
            value: filters.status || '',
            onChange: (ev) => setFilters({ ...filters, status: ev.target.value }),
          },
          e('option', { value: '' }, 'Todos'),
          e('option', { value: 'pending' }, 'Pending'),
          e('option', { value: 'paid' }, 'Paid'),
          e('option', { value: 'failed' }, 'Failed')
        ),
        e(
          'button',
          {
            onClick: () => {
              setPage(1);
              fetchList(1);
            },
          },
          'Buscar Pagamentos'
        )
      ),
      e(
        'div',
        null,
        e(
          'button',
          {
            onClick: async () => {
              // fetch payments with current filters
              const qs = new URLSearchParams();
              if (filters.status) qs.set('status', filters.status);
              qs.set('page', page);
              qs.set('limit', limit);
              const r = await fetch('/api/admin/payments?' + qs.toString(), {
                headers: { Authorization: 'Bearer ' + token },
              });
              const j = await r.json();
              if (j.error) setMessage('Erro: ' + j.error);
              else setMessage('Pagamentos carregados');
            },
          },
          'Carregar Pagamentos'
        )
      )
    )
  );
}

const domRoot = document.getElementById('root');
ReactDOM.createRoot(domRoot).render(React.createElement(App));

function PaymentWidget({ token }) {
  const [registrationId, setRegistrationId] = useState('');
  const [amount, setAmount] = useState('50.00');
  const [message, setMessage] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const cardMountedRef = React.useRef(false);
  const cardRef = React.useRef(null);
  const stripeRef = React.useRef(null);

  async function ensureCardMounted() {
    if (cardMountedRef.current) return;
    if (!window.Stripe) {
      setMessage('Stripe.js não carregado. Verifique a internet ou adicione o script.');
      return;
    }
    if (!window.STRIPE_PUBLISHABLE) {
      setMessage(
        'Defina window.STRIPE_PUBLISHABLE em public/index.html com sua chave publishable do Stripe.'
      );
      return;
    }
    try {
      stripeRef.current = window.Stripe(window.STRIPE_PUBLISHABLE);
      const elements = stripeRef.current.elements();
      const card = elements.create('card');
      card.mount('#card-element');
      cardRef.current = card;
      cardMountedRef.current = true;
    } catch (e) {
      setMessage('Erro ao inicializar Stripe: ' + (e.message || e));
    }
  }

  async function handlePay() {
    setMessage('');
    if (!registrationId) {
      setMessage('Informe o ID da inscrição');
      return;
    }
    if (!amount || Number(amount) <= 0) {
      setMessage('Informe um valor válido');
      return;
    }
    await ensureCardMounted();
    if (!stripeRef.current || !cardRef.current) return;
    setIsProcessing(true);
    try {
      const res = await fetch('/api/payments/stripe-create', {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ registrationId, amount }),
      });
      const j = await res.json();
      if (!res.ok) {
        setMessage('Erro: ' + (j.error || res.statusText));
        setIsProcessing(false);
        return;
      }
      const { clientSecret, paymentId } = j;
      const result = await stripeRef.current.confirmCardPayment(clientSecret, {
        payment_method: { card: cardRef.current },
      });
      if (result.error) {
        setMessage('Pagamento falhou: ' + result.error.message);
        setIsProcessing(false);
        return;
      }
      if (result.paymentIntent && result.paymentIntent.status === 'succeeded') {
        // Notify server to mark payment as confirmed (webhook may also do it)
        await fetch('/api/payments/confirm', {
          method: 'POST',
          headers: { 'content-type': 'application/json', Authorization: 'Bearer ' + token },
          body: JSON.stringify({ paymentId, transactionRef: result.paymentIntent.id }),
        });
        setMessage('Pagamento realizado com sucesso!');
        setRegistrationId('');
      } else {
        setMessage(
          'Pagamento processado com status: ' +
            (result.paymentIntent && result.paymentIntent.status)
        );
      }
    } catch (e) {
      setMessage('Erro no pagamento: ' + (e.message || e));
    }
    setIsProcessing(false);
  }

  useEffect(() => {
    // attempt to mount card if Stripe already loaded
    if (window.Stripe && window.STRIPE_PUBLISHABLE) ensureCardMounted();
    // cleanup on unmount
    return () => {
      try {
        if (cardRef.current) {
          cardRef.current.unmount();
          cardRef.current = null;
        }
      } catch (e) {}
    };
  }, []);

  return e(
    'div',
    { className: 'payment-widget' },
    e(
      'div',
      null,
      e('label', null, 'ID da inscrição'),
      e('input', { value: registrationId, onChange: (ev) => setRegistrationId(ev.target.value) })
    ),
    e(
      'div',
      null,
      e('label', null, 'Valor (ex: 50.00)'),
      e('input', { value: amount, onChange: (ev) => setAmount(ev.target.value) })
    ),
    e('div', { id: 'card-element', style: { marginTop: 8, marginBottom: 8 } }),
    e(
      'div',
      null,
      e(
        'button',
        { onClick: handlePay, disabled: isProcessing },
        isProcessing ? 'Processando...' : 'Pagar com Stripe'
      )
    ),
    message && e('p', { className: 'message' }, message)
  );
}
