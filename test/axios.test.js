import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { startServer } from './server.js';
import axios, { AxiosError, AxiosHeaders, CanceledError, CancelToken, isCancel, toFormData, formToJSON, HttpStatusCode } from '../src/index.js';

let srv, base;
before(async () => {
  srv = await startServer();
  base = srv.base;
});
after(() => srv.close());

test('axios(config), axios(url, config) and axios.get return a full response', async () => {
  const a = await axios({ url: base + '/echo', method: 'get' });
  const b = await axios(base + '/echo', { method: 'delete' });
  const c = await axios.get(base + '/echo');
  assert.equal(a.status, 200);
  assert.equal(a.statusText, 'OK');
  assert.equal(a.data.method, 'GET');
  assert.equal(b.data.method, 'DELETE');
  assert.equal(c.config.method, 'get');
  assert.ok(c.headers instanceof AxiosHeaders);
  assert.equal(c.headers['content-type'], 'application/json');
  assert.equal(c.request.url, base + '/echo');
  assert.equal(c.data.headers.accept, 'application/json, text/plain, */*');
});

test('post/put/patch send objects as JSON', async () => {
  for (const m of ['post', 'put', 'patch']) {
    const { data } = await axios[m](base + '/echo', { name: 'Ann', age: 3 });
    assert.equal(data.method, m.toUpperCase());
    assert.equal(data.headers['content-type'], 'application/json');
    assert.deepEqual(JSON.parse(data.body), { name: 'Ann', age: 3 });
  }
});

test('params are serialized like axios', async () => {
  const d = new Date('2024-01-02T03:04:05.000Z');
  const { data } = await axios.get(base + '/echo', {
    params: { a: 1, ids: [1, 2], q: 'a b', d, n: null, u: undefined, nested: { x: 1 } },
  });
  assert.equal(data.url, '/echo?a=1&ids[]=1&ids[]=2&q=a+b&d=2024-01-02T03:04:05.000Z&nested[x]=1');
  const custom = await axios.get(base + '/echo', { params: { a: 1 }, paramsSerializer: () => 'custom=1' });
  assert.equal(custom.data.url, '/echo?custom=1');
});

test('create() with baseURL, defaults.headers.common and per-method headers', async () => {
  const api = axios.create({ baseURL: base + '/api/', headers: { 'X-App': 'tree' } });
  api.defaults.headers.common['Authorization'] = 'Bearer abc';
  api.defaults.headers.post['X-Post-Only'] = 'yes';
  const g = await api.get('/users');
  assert.equal(g.data.url, '/api/users');
  assert.equal(g.data.headers['x-app'], 'tree');
  assert.equal(g.data.headers.authorization, 'Bearer abc');
  assert.equal(g.data.headers['x-post-only'], undefined);
  const p = await api.post('users', {});
  assert.equal(p.data.headers['x-post-only'], 'yes');
  assert.equal(axios.defaults.headers.common.Authorization, undefined, 'global defaults untouched');
});

test('interceptors: request run last-added first, response in order, eject works', async () => {
  const api = axios.create({ baseURL: base });
  const order = [];
  api.interceptors.request.use(config => (order.push('req1'), config));
  api.interceptors.request.use(config => {
    order.push('req2');
    config.headers.Authorization = 'Bearer from-interceptor';
    return config;
  });
  const ejected = api.interceptors.request.use(config => (order.push('ejected'), config));
  api.interceptors.request.eject(ejected);
  api.interceptors.response.use(res => (order.push('res1'), res));
  api.interceptors.response.use(res => (order.push('res2'), { ...res, extra: true }));
  const res = await api.get('/echo');
  assert.deepEqual(order, ['req2', 'req1', 'res1', 'res2']);
  assert.equal(res.data.headers.authorization, 'Bearer from-interceptor');
  assert.equal(res.extra, true);
});

test('response interceptor can recover from an error', async () => {
  const api = axios.create({ baseURL: base });
  api.interceptors.response.use(null, error => ({ recovered: error.response.status }));
  assert.deepEqual(await api.get('/status/401'), { recovered: 401 });
});

test('runWhen skips an interceptor', async () => {
  const api = axios.create({ baseURL: base });
  api.interceptors.request.use(c => ((c.headers['X-Ran'] = '1'), c), null, { runWhen: c => c.method === 'post' });
  assert.equal((await api.get('/echo')).data.headers['x-ran'], undefined);
  assert.equal((await api.post('/echo')).data.headers['x-ran'], '1');
});

test('bad status codes reject with AxiosError', async () => {
  const e404 = await axios.get(base + '/status/404').catch(e => e);
  assert.ok(e404 instanceof AxiosError);
  assert.ok(axios.isAxiosError(e404));
  assert.equal(e404.message, 'Request failed with status code 404');
  assert.equal(e404.code, 'ERR_BAD_REQUEST');
  assert.equal(e404.status, 404);
  assert.equal(e404.response.status, 404);
  assert.deepEqual(e404.response.data, { code: 404 });
  assert.equal(e404.config.url, base + '/status/404');
  assert.equal(e404.toJSON().status, 404);

  const e500 = await axios.get(base + '/status/500').catch(e => e);
  assert.equal(e500.code, 'ERR_BAD_RESPONSE');

  const ok = await axios.get(base + '/status/404', { validateStatus: () => true });
  assert.equal(ok.status, 404);
});

test('timeout rejects with ECONNABORTED (or ETIMEDOUT with clarifyTimeoutError)', async () => {
  const e = await axios.get(base + '/slow', { timeout: 50 }).catch(e => e);
  assert.equal(e.code, 'ECONNABORTED');
  assert.equal(e.message, 'timeout of 50ms exceeded');
  const e2 = await axios
    .get(base + '/slow', { timeout: 50, timeoutErrorMessage: 'too slow', transitional: { clarifyTimeoutError: true } })
    .catch(e => e);
  assert.equal(e2.code, 'ETIMEDOUT');
  assert.equal(e2.message, 'too slow');
});

test('AbortController signal cancels', async () => {
  const controller = new AbortController();
  const p = axios.get(base + '/slow', { signal: controller.signal });
  setTimeout(() => controller.abort(), 20);
  const e = await p.catch(e => e);
  assert.ok(e instanceof CanceledError);
  assert.ok(isCancel(e));
  assert.equal(e.code, 'ERR_CANCELED');
  assert.equal(e.message, 'canceled');

  const already = new AbortController();
  already.abort();
  assert.ok(axios.isCancel(await axios.get(base + '/echo', { signal: already.signal }).catch(e => e)));
});

test('CancelToken.source cancels with a message', async () => {
  const source = axios.CancelToken.source();
  const p = axios.get(base + '/slow', { cancelToken: source.token });
  setTimeout(() => source.cancel('Operation canceled by the user.'), 20);
  const e = await p.catch(e => e);
  assert.ok(axios.isCancel(e));
  assert.equal(e.message, 'Operation canceled by the user.');

  let cancel;
  const token = new CancelToken(c => (cancel = c));
  cancel('early');
  assert.throws(() => token.throwIfRequested(), /early/);
});

test('network errors reject with ERR_NETWORK', async () => {
  const e = await axios.get('http://127.0.0.1:1/nothing').catch(e => e);
  assert.equal(e.code, 'ERR_NETWORK');
  assert.equal(e.message, 'Network Error');
  assert.equal(e.response, undefined);
});

test('responseType text, arraybuffer, blob, and forced JSON parsing', async () => {
  assert.equal((await axios.get(base + '/text')).data, 'hello');
  assert.deepEqual((await axios.get(base + '/json-as-text')).data, { a: 1 });
  assert.equal((await axios.get(base + '/json-as-text', { responseType: 'text' })).data, '{"a":1}');
  const buf = (await axios.get(base + '/bytes', { responseType: 'arraybuffer' })).data;
  assert.ok(buf instanceof ArrayBuffer);
  assert.equal(buf.byteLength, 5000);
  const blob = (await axios.get(base + '/bytes', { responseType: 'blob' })).data;
  assert.ok(blob instanceof Blob);
  assert.equal(blob.size, 5000);
  assert.equal((await axios.get(base + '/bad-json')).data, '{oops');
  const strict = await axios
    .get(base + '/bad-json', { responseType: 'json', transitional: { silentJSONParsing: false } })
    .catch(e => e);
  assert.equal(strict.code, 'ERR_BAD_RESPONSE');
  const empty = await axios.get(base + '/empty');
  assert.equal(empty.status, 204);
  assert.equal(empty.data, '');
});

test('postForm and FormData send multipart', async () => {
  const { data } = await axios.postForm(base + '/echo', { user: { name: 'Ann' }, tags: ['a', 'b'] });
  assert.match(data.headers['content-type'], /^multipart\/form-data; boundary=/);
  assert.match(data.body, /name="user\[name\]"\r\n\r\nAnn/);
  assert.match(data.body, /name="tags\[\]"\r\n\r\na/);
  const fd = new FormData();
  fd.append('x', '1');
  const r2 = await axios.post(base + '/echo', fd);
  assert.match(r2.data.headers['content-type'], /^multipart\/form-data; boundary=/);
});

test('urlencoded bodies', async () => {
  const r1 = await axios.post(base + '/echo', new URLSearchParams({ a: '1', b: 'x y' }));
  assert.equal(r1.data.headers['content-type'], 'application/x-www-form-urlencoded;charset=utf-8');
  assert.equal(r1.data.body, 'a=1&b=x+y');
  const r2 = await axios.post(base + '/echo', { a: 1, list: [1, 2] }, {
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  });
  assert.equal(r2.data.body, 'a=1&list%5B%5D=1&list%5B%5D=2');
  const r3 = await axios.post(base + '/echo', 'raw=string');
  assert.equal(r3.data.headers['content-type'], 'application/x-www-form-urlencoded');
  assert.equal(r3.data.body, 'raw=string');
});

test('auth sends a Basic Authorization header', async () => {
  const { data } = await axios.get(base + '/echo', { auth: { username: 'user', password: 'pässword' } });
  assert.equal(data.headers.authorization, 'Basic ' + Buffer.from('user:pässword').toString('base64'));
});

test('response headers: case-insensitive get, set-cookie array', async () => {
  const res = await axios.get(base + '/cookies');
  assert.equal(res.headers.get('Content-Type'), 'application/json');
  assert.ok(res.headers.has('CONTENT-TYPE'));
  assert.equal(res.headers.getContentType(), 'application/json');
  assert.deepEqual(res.headers['set-cookie'], ['a=1', 'b=2']);
});

test('custom transformRequest and transformResponse', async () => {
  const res = await axios.post(base + '/echo', { a: 1 }, {
    transformRequest: [(data, headers) => {
      headers['Content-Type'] = 'text/plain';
      return 'A=' + data.a;
    }],
    transformResponse: [...axios.defaults.transformResponse, data => ({ ...data, transformed: true })],
  });
  assert.equal(res.data.body, 'A=1');
  assert.equal(res.data.headers['content-type'], 'text/plain');
  assert.equal(res.data.transformed, true);
});

test('onDownloadProgress reports progress', async () => {
  const events = [];
  await axios.get(base + '/bytes', { responseType: 'arraybuffer', onDownloadProgress: e => events.push(e) });
  const last = events.at(-1);
  assert.equal(last.loaded, 5000);
  assert.equal(last.total, 5000);
  assert.equal(last.progress, 1);
  assert.equal(last.download, true);
});

test('maxContentLength rejects large responses', async () => {
  const e = await axios.get(base + '/bytes', { maxContentLength: 100 }).catch(e => e);
  assert.equal(e.code, 'ERR_BAD_RESPONSE');
  assert.match(e.message, /maxContentLength size of 100 exceeded/);
});

test('custom adapter', async () => {
  const res = await axios.get('/anything', {
    adapter: config => Promise.resolve({ data: '{"fake":true}', status: 200, statusText: 'OK', headers: {}, config, request: {} }),
  });
  assert.deepEqual(res.data, { fake: true });
  assert.ok(res.headers instanceof AxiosHeaders);
});

test('getUri, all, spread, HttpStatusCode', async () => {
  assert.equal(axios.getUri({ baseURL: 'https://x.com/api', url: '/users', params: { page: 2 } }), 'https://x.com/api/users?page=2');
  const sum = await axios.all([Promise.resolve(1), Promise.resolve(2)]).then(axios.spread((a, b) => a + b));
  assert.equal(sum, 3);
  assert.equal(HttpStatusCode.NotFound, 404);
  assert.equal(HttpStatusCode[404], 'NotFound');
});

test('mergeConfig deep-merges params and headers case-insensitively', () => {
  const merged = axios.mergeConfig(
    { url: '/a', params: { a: 1 }, headers: { 'content-type': 'x', common: { A: 1 } }, timeout: 5 },
    { params: { b: 2 }, headers: { 'Content-Type': 'y' } },
  );
  assert.equal(merged.url, undefined);
  assert.deepEqual(merged.params, { a: 1, b: 2 });
  assert.deepEqual(merged.headers, { 'content-type': 'y', common: { A: 1 } });
  assert.equal(merged.timeout, 5);
});

test('AxiosHeaders behaves like axios', () => {
  const h = new AxiosHeaders({ 'content-type': 'text/html' });
  h.set('Content-Type', 'application/json', false);
  assert.equal(h.get('content-type'), 'text/html');
  h.set('CONTENT-TYPE', 'application/json');
  assert.equal(h['content-type'], 'application/json');
  h.set('x-false', false);
  h.set('X-False', 'v');
  assert.equal(h.get('x-false'), false);
  assert.deepEqual({ ...h.toJSON() }, { 'content-type': 'application/json' });
  assert.deepEqual({ ...new AxiosHeaders('Foo: 1\nBar: 2').toJSON() }, { foo: '1', bar: '2' });
  assert.deepEqual(h.get('content-type', /\/(\w+)/)[1], 'json');
  assert.ok(h.delete('Content-Type'));
  const n = new AxiosHeaders({ 'x-a': 1, 'X-A': 2 }).normalize(true);
  assert.deepEqual({ ...n }, { 'X-A': '2' });
  assert.equal(AxiosHeaders.concat({ a: 1 }, { b: 2 }).toString(), 'a: 1\nb: 2');
});

test('toFormData and formToJSON round trip', () => {
  const fd = toFormData({ user: { name: 'Ann', tags: ['x', 'y'] }, ok: true });
  assert.deepEqual([...fd.entries()], [['user[name]', 'Ann'], ['user[tags][0]', 'x'], ['user[tags][1]', 'y'], ['ok', 'true']]);
  assert.deepEqual(formToJSON(fd), { user: { name: 'Ann', tags: ['x', 'y'] }, ok: 'true' });
});

test('instance can be called directly and has all axios statics on the default export', () => {
  const api = axios.create();
  assert.equal(typeof api, 'function');
  for (const k of ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'request', 'getUri', 'postForm', 'putForm', 'patchForm', 'create', 'interceptors', 'defaults']) {
    assert.ok(k in api, k);
  }
  for (const k of ['Axios', 'AxiosError', 'CanceledError', 'CancelToken', 'isCancel', 'all', 'spread', 'isAxiosError', 'toFormData', 'formToJSON', 'AxiosHeaders', 'HttpStatusCode', 'mergeConfig', 'getAdapter', 'VERSION']) {
    assert.ok(k in axios, k);
  }
  assert.equal(axios.default, axios);
});
