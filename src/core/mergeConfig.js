// Merge two configs the way axios does: url/method/data only come from the
// second config, headers and other plain objects are deep-merged.

import AxiosHeaders from './AxiosHeaders.js';
import { isArray, isPlainObject, isUndefined, merge } from '../utils.js';

const headersToObject = thing => (thing instanceof AxiosHeaders ? { ...thing } : thing);

export default function mergeConfig(config1 = {}, config2 = {}) {
  const config = {};

  function getMergedValue(target, source, caseless) {
    if (isPlainObject(target) && isPlainObject(source)) return merge(caseless, target, source);
    if (isPlainObject(source)) return merge(caseless, {}, source);
    if (isArray(source)) return source.slice();
    return source;
  }

  function mergeDeepProperties(a, b, prop, caseless) {
    if (!isUndefined(b)) return getMergedValue(a, b, caseless);
    if (!isUndefined(a)) return getMergedValue(undefined, a, caseless);
  }

  function valueFromConfig2(a, b) {
    if (!isUndefined(b)) return getMergedValue(undefined, b);
  }

  function defaultToConfig2(a, b) {
    if (!isUndefined(b)) return getMergedValue(undefined, b);
    if (!isUndefined(a)) return getMergedValue(undefined, a);
  }

  function mergeDirectKeys(a, b, prop) {
    if (prop in config2) return getMergedValue(a, b);
    if (prop in config1) return getMergedValue(undefined, a);
  }

  const mergeMap = {
    url: valueFromConfig2,
    method: valueFromConfig2,
    data: valueFromConfig2,
    baseURL: defaultToConfig2,
    transformRequest: defaultToConfig2,
    transformResponse: defaultToConfig2,
    paramsSerializer: defaultToConfig2,
    timeout: defaultToConfig2,
    timeoutMessage: defaultToConfig2,
    withCredentials: defaultToConfig2,
    withXSRFToken: defaultToConfig2,
    adapter: defaultToConfig2,
    responseType: defaultToConfig2,
    xsrfCookieName: defaultToConfig2,
    xsrfHeaderName: defaultToConfig2,
    onUploadProgress: defaultToConfig2,
    onDownloadProgress: defaultToConfig2,
    decompress: defaultToConfig2,
    maxContentLength: defaultToConfig2,
    maxBodyLength: defaultToConfig2,
    beforeRedirect: defaultToConfig2,
    transport: defaultToConfig2,
    httpAgent: defaultToConfig2,
    httpsAgent: defaultToConfig2,
    cancelToken: defaultToConfig2,
    socketPath: defaultToConfig2,
    responseEncoding: defaultToConfig2,
    validateStatus: mergeDirectKeys,
    headers: (a, b, prop) => mergeDeepProperties(headersToObject(a), headersToObject(b), prop, true),
  };

  for (const prop of Object.keys({ ...config1, ...config2 })) {
    if (prop === '__proto__' || prop === 'constructor' || prop === 'prototype') continue;
    const mergeFn = mergeMap[prop] || mergeDeepProperties;
    const value = mergeFn(config1[prop], config2[prop], prop);
    if (!isUndefined(value) || mergeFn === mergeDirectKeys) config[prop] = value;
  }
  return config;
}
