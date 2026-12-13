import InterceptorManager from './InterceptorManager.js';
import dispatchRequest from './dispatchRequest.js';
import mergeConfig from './mergeConfig.js';
import AxiosHeaders from './AxiosHeaders.js';
import buildURL from '../helpers/buildURL.js';
import buildFullPath from '../helpers/buildFullPath.js';
import { isFunction, merge } from '../utils.js';

const METHOD_KEYS = ['delete', 'get', 'head', 'post', 'put', 'patch', 'options', 'common'];

export default class Axios {
  constructor(instanceConfig) {
    this.defaults = instanceConfig || {};
    this.interceptors = {
      request: new InterceptorManager(),
      response: new InterceptorManager(),
    };
  }

  /** request(config) or request(url, config). */
  request(configOrUrl, config) {
    if (typeof configOrUrl === 'string') {
      config = config || {};
      config.url = configOrUrl;
    } else {
      config = configOrUrl || {};
    }

    config = mergeConfig(this.defaults, config);

    if (isFunction(config.paramsSerializer)) config.paramsSerializer = { serialize: config.paramsSerializer };
    if (config.allowAbsoluteUrls === undefined) config.allowAbsoluteUrls = this.defaults.allowAbsoluteUrls ?? true;
    config.method = (config.method || this.defaults.method || 'get').toLowerCase();

    // headers.common and headers[method] are folded into the flat header list.
    const headers = config.headers;
    const contextHeaders = headers && merge(true, headers.common, headers[config.method]);
    if (headers) for (const key of METHOD_KEYS) delete headers[key];
    config.headers = AxiosHeaders.concat(contextHeaders, headers);

    // Request interceptors run last-added-first; response interceptors in order.
    const requestChain = [];
    let synchronous = true;
    this.interceptors.request.forEach(interceptor => {
      if (isFunction(interceptor.runWhen) && interceptor.runWhen(config) === false) return;
      synchronous = synchronous && interceptor.synchronous;
      requestChain.unshift(interceptor.fulfilled, interceptor.rejected);
    });
    const responseChain = [];
    this.interceptors.response.forEach(interceptor => {
      responseChain.push(interceptor.fulfilled, interceptor.rejected);
    });

    let promise;
    if (!synchronous) {
      const chain = [...requestChain, dispatchRequest.bind(this), undefined, ...responseChain];
      promise = Promise.resolve(config);
      for (let i = 0; i < chain.length; i += 2) promise = promise.then(chain[i], chain[i + 1]);
      return promise;
    }

    let newConfig = config;
    for (let i = 0; i < requestChain.length; i += 2) {
      try {
        newConfig = requestChain[i](newConfig);
      } catch (error) {
        if (requestChain[i + 1]) requestChain[i + 1].call(this, error);
        break;
      }
    }
    try {
      promise = dispatchRequest.call(this, newConfig);
    } catch (error) {
      return Promise.reject(error);
    }
    for (let i = 0; i < responseChain.length; i += 2) promise = promise.then(responseChain[i], responseChain[i + 1]);
    return promise;
  }

  /** The full URL a config would request, with baseURL and params applied. */
  getUri(config) {
    config = mergeConfig(this.defaults, config);
    const fullPath = buildFullPath(config.baseURL, config.url, config.allowAbsoluteUrls);
    return buildURL(fullPath, config.params, config.paramsSerializer);
  }
}

for (const method of ['delete', 'get', 'head', 'options']) {
  Axios.prototype[method] = function (url, config) {
    return this.request(mergeConfig(config || {}, { method, url, data: (config || {}).data }));
  };
}

for (const method of ['post', 'put', 'patch']) {
  const withData = isForm =>
    function (url, data, config) {
      return this.request(
        mergeConfig(config || {}, {
          method,
          headers: isForm ? { 'Content-Type': 'multipart/form-data' } : {},
          url,
          data,
        }),
      );
    };
  Axios.prototype[method] = withData(false);
  Axios.prototype[method + 'Form'] = withData(true);
}
