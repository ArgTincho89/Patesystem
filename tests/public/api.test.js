const API = require('../../public/js/api.js');

function mockFetch(data, ok = true) {
  global.fetch = jest.fn().mockResolvedValue({
    ok,
    json: () => Promise.resolve(data)
  });
}

describe('API client', () => {
  afterEach(() => jest.resetAllMocks());

  test('request sends method, JSON body and credentials', async () => {
    mockFetch({ value: 1 });
    const result = await API.request('POST', '/foo', { a: 1 });
    expect(result).toEqual({ value: 1 });
    expect(fetch).toHaveBeenCalledWith('/api/foo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ a: 1 })
    });
  });

  test('request omits body when none is given', async () => {
    mockFetch({});
    await API.get('/bar');
    expect(fetch).toHaveBeenCalledWith('/api/bar', expect.not.objectContaining({ body: expect.anything() }));
  });

  test('request throws using the server error message when not ok', async () => {
    mockFetch({ error: 'Nope' }, false);
    await expect(API.get('/bad')).rejects.toThrow('Nope');
  });

  test('request throws a default message when server gives none', async () => {
    mockFetch({}, false);
    await expect(API.get('/bad')).rejects.toThrow('Error de servidor');
  });

  test('all verb helpers delegate to request with the right method', async () => {
    mockFetch({ ok: true });
    await API.post('/x', { a: 1 });
    await API.put('/x', { a: 1 });
    await API.patch('/x', { a: 1 });
    await API.delete('/x');
    const methods = fetch.mock.calls.map(([, opts]) => opts.method);
    expect(methods).toEqual(['POST', 'PUT', 'PATCH', 'DELETE']);
  });

  test('auth namespace calls expected endpoints', async () => {
    mockFetch({});
    await API.auth.me();
    await API.auth.register({ email: 'a' });
    await API.auth.login({ email: 'a' });
    await API.auth.logout();
    await API.auth.forgotPassword('a@a.com');
    await API.auth.resetPassword('tok', 'new');
    await API.auth.uploadPhoto('data');
    await API.auth.deletePhoto();
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      '/api/auth/me', '/api/auth/register', '/api/auth/login', '/api/auth/logout',
      '/api/auth/forgot-password', '/api/auth/reset-password', '/api/auth/photo', '/api/auth/photo'
    ]);
  });

  test('categories namespace calls expected endpoints', async () => {
    mockFetch({});
    await API.categories.list();
    await API.categories.create({ nombre: 'x' });
    await API.categories.update('1', { nombre: 'y' });
    await API.categories.delete('1');
    await API.categories.reorder(['1', '2']);
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual(['/api/categories', '/api/categories', '/api/categories/1', '/api/categories/1', '/api/categories/reorder']);
  });

  test('transactions namespace builds query strings and endpoints', async () => {
    mockFetch({});
    await API.transactions.list();
    await API.transactions.list('2024-01');
    await API.transactions.list('2024-01', 'acc1');
    await API.transactions.create({});
    await API.transactions.update('t1', {});
    await API.transactions.delete('t1');
    await API.transactions.recurringTotal('2024-01');
    await API.transactions.postOccurrence('t1', '2024-01-05');
    await API.transactions.updateOccurrence('t1', '2024-01-05', {});
    await API.transactions.skipOccurrence('t1', '2024-01-05');
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      '/api/transactions',
      '/api/transactions?month=2024-01',
      '/api/transactions?month=2024-01&accountId=acc1',
      '/api/transactions',
      '/api/transactions/t1',
      '/api/transactions/t1',
      '/api/transactions/recurring-total?month=2024-01',
      '/api/transactions/t1/occurrences/2024-01-05/post',
      '/api/transactions/t1/occurrences/2024-01-05',
      '/api/transactions/t1/occurrences/2024-01-05'
    ]);
  });

  test('summary namespace supports optional compare param', async () => {
    mockFetch({});
    await API.summary.get('2024-01');
    await API.summary.burnRate('2024-01');
    await API.summary.burnRate('2024-01', '2023-12');
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      '/api/summary?month=2024-01',
      '/api/summary/burn-rate?month=2024-01',
      '/api/summary/burn-rate?month=2024-01&compare=2023-12'
    ]);
  });

  test('trends namespace supports optional categoryId', async () => {
    mockFetch({});
    await API.trends.get('2024-01', '2024-06');
    await API.trends.get('2024-01', '2024-06', 'cat1');
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      '/api/trends?from=2024-01&to=2024-06',
      '/api/trends?from=2024-01&to=2024-06&categoryId=cat1'
    ]);
  });

  test('goals namespace supports optional month', async () => {
    mockFetch({});
    await API.goals.list();
    await API.goals.list('2024-01');
    await API.goals.create({});
    await API.goals.delete('g1');
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual(['/api/goals', '/api/goals?month=2024-01', '/api/goals', '/api/goals/g1']);
  });

  test('accounts namespace calls expected endpoints', async () => {
    mockFetch({});
    await API.accounts.list();
    await API.accounts.setup();
    await API.accounts.rollbackMigration();
    await API.accounts.reapplyMigration();
    await API.accounts.settings();
    await API.accounts.updateSettings({});
    await API.accounts.create({});
    await API.accounts.update('a1', {});
    await API.accounts.archive('a1');
    await API.accounts.delete('a1');
    await API.accounts.reconcile('a1', {});
    await API.accounts.reconciliation('a1');
    await API.accounts.forecast('a1');
    await API.accounts.alerts();
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual([
      '/api/accounts', '/api/accounts/setup', '/api/accounts/migration/rollback', '/api/accounts/migration/reapply',
      '/api/accounts/settings', '/api/accounts/settings', '/api/accounts', '/api/accounts/a1',
      '/api/accounts/a1/archive', '/api/accounts/a1', '/api/accounts/a1/reconcile', '/api/accounts/a1/reconciliation',
      '/api/accounts/a1/forecast', '/api/accounts/alerts'
    ]);
  });

  test('transfers namespace calls expected endpoints', async () => {
    mockFetch({});
    await API.transfers.list();
    await API.transfers.create({});
    await API.transfers.update('t1', {});
    await API.transfers.post('t1');
    await API.transfers.delete('t1');
    const urls = fetch.mock.calls.map(([url]) => url);
    expect(urls).toEqual(['/api/transfers', '/api/transfers', '/api/transfers/t1', '/api/transfers/t1/post', '/api/transfers/t1']);
  });
});
