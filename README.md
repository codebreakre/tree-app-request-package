# tree-app-request-package

A promise-based HTTP client with the same API as [axios](https://axios-http.com), built on `fetch`. It has no runtime dependencies, works in browsers and Node 18+, and ships TypeScript types.

Code written for axios works with it unchanged. Only the import changes:

```js
import axios from 'tree-app-request-package';
```

## Install

```
npm install tree-app-request-package
```

## Examples

```js
// GET with query params
const { data } = await axios.get('/users', { params: { page: 2, ids: [1, 2] } });
// -> /users?page=2&ids[]=1&ids[]=2

// POST JSON
await axios.post('/users', { name: 'Ann' });

// Config form, or url + config
await axios({ method: 'put', url: '/users/1', data: { name: 'Bob' } });
await axios('/users/1', { method: 'delete' });

// Instances with their own defaults
const api = axios.create({ baseURL: 'https://api.example.com', timeout: 10000 });
api.defaults.headers.common['Authorization'] = `Bearer ${token}`;

// Interceptors
api.interceptors.request.use(config => {
  config.headers.Authorization = `Bearer ${getToken()}`;
  return config;
});
api.interceptors.response.use(
  response => response,
  error => {
    if (error.response?.status === 401) logout();
    return Promise.reject(error);
  },
);

// Errors
try {
  await api.get('/missing');
} catch (error) {
  if (axios.isAxiosError(error)) {
    error.response?.status; // 404
    error.response?.data;   // parsed body
    error.code;             // 'ERR_BAD_REQUEST'
  }
}

// Cancel
const controller = new AbortController();
axios.get('/slow', { signal: controller.signal });
controller.abort();

// Forms
await axios.postForm('/upload', { file: fileInput.files[0], user: { name: 'Ann' } });
```

## API

All of these work the same way as in axios:

- `axios(config)`, `axios(url, config)` and `axios.request(config)`.
- `get`, `delete`, `head` and `options` take `(url, config)`.
- `post`, `put`, `patch`, `postForm`, `putForm` and `patchForm` take `(url, data, config)`.
- `axios.create(config)`, `axios.defaults` (including `headers.common` and `headers.get`/`post`/…), and `axios.getUri(config)`.
- `interceptors.request` and `interceptors.response`: `use(onFulfilled, onRejected, { synchronous, runWhen })`, `eject(id)`, `clear()`.
- `AxiosError` with `code`, `config`, `request`, `response`, `status` and `toJSON()`. The codes are `ERR_BAD_REQUEST` (4xx), `ERR_BAD_RESPONSE` (5xx), `ECONNABORTED` / `ETIMEDOUT` (timeout), `ERR_NETWORK` and `ERR_CANCELED`.
- `CanceledError`, `isCancel`, `CancelToken`, `CancelToken.source()` and `signal`.
- `AxiosHeaders`: case-insensitive, with `set`, `get`, `has`, `delete`, `normalize`, `toJSON`, `getContentType()` and the other accessors.
- `all`, `spread`, `isAxiosError`, `toFormData`, `formToJSON`, `mergeConfig`, `getAdapter`, `HttpStatusCode` and `VERSION`.

Request config supports these options:
- **URL and request:** `url`, `method`, `baseURL`, `allowAbsoluteUrls`, `headers`, `params`, `paramsSerializer`, `data`, `auth`.
- **Transforms:** `transformRequest`, `transformResponse`, `formSerializer`, `parseReviver`.
- **Response handling:** `responseType` (`json`, `text`, `arraybuffer`, `blob`, `formdata`, `stream`), `validateStatus`, `maxContentLength`, `onDownloadProgress`.
- **Timeouts and cancelling:** `timeout`, `timeoutErrorMessage`, `signal`, `cancelToken`.
- **Credentials and XSRF:** `withCredentials`, `xsrfCookieName`, `xsrfHeaderName`, `withXSRFToken`.
- **Advanced:** `transitional`, `adapter`, `fetchOptions`, `env.fetch`.

## Differences from axios

Every request goes through `fetch`; there is no XMLHttpRequest adapter and no Node `http` adapter. That has these consequences:

- `onUploadProgress` is not called.
- Node-only options are ignored: `proxy`, `httpAgent`, `httpsAgent`, `maxRedirects`, `beforeRedirect`, `socketPath`, `decompress`, `maxBodyLength`.
- `response.request` is a plain object (`{ url, method, headers, ... }`), not an XMLHttpRequest.
- `responseType: 'document'` returns text.

## Development

```
npm install
npm test           # 26 tests against a local HTTP server
npm run typecheck  # checks that axios-style TypeScript code compiles
```
