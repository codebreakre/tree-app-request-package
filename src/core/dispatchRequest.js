// Run transformRequest, send through the adapter, then run transformResponse.

import AxiosHeaders from './AxiosHeaders.js';
import CanceledError from '../cancel/CanceledError.js';
import isCancel from '../cancel/isCancel.js';
import defaults from '../defaults.js';
import { getAdapter } from '../adapters/adapters.js';

function throwIfCancellationRequested(config) {
  if (config.cancelToken) config.cancelToken.throwIfRequested();
  if (config.signal && config.signal.aborted) throw new CanceledError(null, config);
}

export function transformData(fns, response) {
  const config = this;
  const context = response || config;
  const headers = AxiosHeaders.from(context.headers);
  let data = context.data;
  for (const fn of [fns || []].flat()) {
    data = fn.call(config, data, headers.normalize(), response ? response.status : undefined);
  }
  headers.normalize();
  return data;
}

export default function dispatchRequest(config) {
  throwIfCancellationRequested(config);

  config.headers = AxiosHeaders.from(config.headers);
  config.data = transformData.call(config, config.transformRequest);
  if (['post', 'put', 'patch'].includes(config.method)) {
    config.headers.setContentType('application/x-www-form-urlencoded', false);
  }

  const adapter = getAdapter(config.adapter || defaults.adapter);

  return Promise.resolve(adapter(config)).then(
    response => {
      throwIfCancellationRequested(config);
      response.data = transformData.call(config, config.transformResponse, response);
      response.headers = AxiosHeaders.from(response.headers);
      return response;
    },
    reason => {
      if (!isCancel(reason)) {
        throwIfCancellationRequested(config);
        if (reason && reason.response) {
          reason.response.data = transformData.call(config, config.transformResponse, reason.response);
          reason.response.headers = AxiosHeaders.from(reason.response.headers);
        }
      }
      return Promise.reject(reason);
    },
  );
}
