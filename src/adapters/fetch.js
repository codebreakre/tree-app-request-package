// The default adapter: sends the request with fetch (browsers and Node 18+).

import AxiosError from '../core/AxiosError.js';
import AxiosHeaders from '../core/AxiosHeaders.js';
import CanceledError from '../cancel/CanceledError.js';
import settle from '../core/settle.js';
import buildURL from '../helpers/buildURL.js';
import buildFullPath from '../helpers/buildFullPath.js';
import defaults from '../defaults.js';
import { base64, isFormData, isFunction, isReadableStream } from '../utils.js';

const NO_BODY_METHODS = new Set(['GET', 'HEAD']);

function readCookie(name) {
  const match = document.cookie.match(new RegExp('(?:^|; )' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '=([^;]*)'));
  return match ? decodeURIComponent(match[1]) : null;
}

function isURLSameOrigin(url) {
  try {
    return new URL(url, location.href).origin === location.origin;
  } catch {
    return false;
  }
}

async function readBytes(res, config, total) {
  if (!res.body) return new Uint8Array(0);
  const chunks = [];
  let loaded = 0;
  const reader = res.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    if (config.maxContentLength > -1 && loaded > config.maxContentLength) {
      reader.cancel();
      throw new AxiosError(`maxContentLength size of ${config.maxContentLength} exceeded`, AxiosError.ERR_BAD_RESPONSE, config);
    }
    if (config.onDownloadProgress) {
      config.onDownloadProgress({
        loaded,
        total,
        progress: total ? loaded / total : undefined,
        bytes: value.length,
        rate: undefined,
        estimated: undefined,
        lengthComputable: !!total,
        download: true,
      });
    }
  }
  const out = new Uint8Array(loaded);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export default async function fetchAdapter(config) {
  const fetchFn = (config.env && config.env.fetch) || globalThis.fetch;
  const method = (config.method || 'get').toUpperCase();
  const fullPath = buildFullPath(config.baseURL, config.url, config.allowAbsoluteUrls);
  const url = buildURL(fullPath, config.params, config.paramsSerializer);
  const headers = AxiosHeaders.from(config.headers).normalize();
  let data = config.data;

  if (config.auth) {
    const { username = '', password = '' } = config.auth;
    headers.set('Authorization', 'Basic ' + base64(username + ':' + password));
  }

  // Let fetch set the multipart boundary itself.
  if (isFormData(data)) headers.setContentType(false);
  if (data === undefined || NO_BODY_METHODS.has(method)) {
    data = undefined;
    headers.setContentType(null);
  }

  // XSRF protection, browsers only.
  if (typeof document !== 'undefined' && typeof location !== 'undefined') {
    let withXSRFToken = config.withXSRFToken;
    if (isFunction(withXSRFToken)) withXSRFToken = withXSRFToken(config);
    if (withXSRFToken || (withXSRFToken !== false && isURLSameOrigin(url))) {
      const token = config.xsrfHeaderName && config.xsrfCookieName && readCookie(config.xsrfCookieName);
      if (token) headers.set(config.xsrfHeaderName, token);
    }
  }

  // One AbortController for the user's signal, the CancelToken and the timeout.
  const controller = new AbortController();
  let timedOut = false;
  let cancelReason;
  const onCancel = reason => {
    if (controller.signal.aborted) return;
    cancelReason = reason;
    controller.abort();
  };
  const onSignalAbort = () => onCancel();
  if (config.cancelToken) config.cancelToken.subscribe(onCancel);
  if (config.signal) {
    if (config.signal.aborted) onCancel();
    else config.signal.addEventListener('abort', onSignalAbort);
  }
  const timer =
    config.timeout > 0 &&
    setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, config.timeout);

  const init = {
    ...config.fetchOptions,
    method,
    headers: headers.toJSON(true),
    body: data,
    signal: controller.signal,
  };
  if (config.withCredentials) init.credentials = 'include';
  if (isReadableStream(data)) init.duplex = 'half';
  const request = { url, ...init };

  let res, responseData;
  try {
    res = await fetchFn(url, init);

    if (config.responseType === 'stream') {
      responseData = res.body;
    } else {
      const total = +res.headers.get('content-length') || undefined;
      if (config.maxContentLength > -1 && total > config.maxContentLength) {
        throw new AxiosError(`maxContentLength size of ${config.maxContentLength} exceeded`, AxiosError.ERR_BAD_RESPONSE, config, request);
      }
      const bytes = await readBytes(res, config, total);
      const body = new Response(bytes, { headers: { 'content-type': res.headers.get('content-type') || '' } });
      switch (config.responseType) {
        case 'arraybuffer':
          responseData = await body.arrayBuffer();
          break;
        case 'blob':
          responseData = await body.blob();
          break;
        case 'formdata':
          responseData = await body.formData();
          break;
        default:
          responseData = await body.text();
      }
    }
  } catch (err) {
    if (timedOut) {
      const transitional = config.transitional || defaults.transitional;
      throw new AxiosError(
        config.timeoutErrorMessage || `timeout of ${config.timeout}ms exceeded`,
        transitional.clarifyTimeoutError ? AxiosError.ETIMEDOUT : AxiosError.ECONNABORTED,
        config,
        request,
      );
    }
    if (controller.signal.aborted) {
      throw cancelReason instanceof CanceledError ? cancelReason : new CanceledError(null, config, request);
    }
    if (err instanceof AxiosError) {
      err.request ||= request;
      throw err;
    }
    if (err && err.name === 'TypeError') {
      const e = new AxiosError('Network Error', AxiosError.ERR_NETWORK, config, request);
      e.cause = err.cause || err;
      throw e;
    }
    throw AxiosError.from(err, err && err.code, config, request);
  } finally {
    clearTimeout(timer);
    if (config.cancelToken) config.cancelToken.unsubscribe(onCancel);
    if (config.signal) config.signal.removeEventListener('abort', onSignalAbort);
  }

  const responseHeaders = new AxiosHeaders();
  for (const [name, value] of res.headers) if (name !== 'set-cookie') responseHeaders.set(name, value);
  const cookies = isFunction(res.headers.getSetCookie) ? res.headers.getSetCookie() : [];
  if (cookies.length) responseHeaders.set('set-cookie', cookies);

  return settle({
    data: responseData,
    status: res.status,
    statusText: res.statusText,
    headers: responseHeaders,
    config,
    request,
  });
}
