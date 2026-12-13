// An HTTP client with the same API as axios, built on fetch.

import Axios from './core/Axios.js';
import AxiosError from './core/AxiosError.js';
import AxiosHeaders from './core/AxiosHeaders.js';
import mergeConfig from './core/mergeConfig.js';
import defaults from './defaults.js';
import CanceledError from './cancel/CanceledError.js';
import CancelToken from './cancel/CancelToken.js';
import isCancel from './cancel/isCancel.js';
import toFormData from './helpers/toFormData.js';
import formDataToJSON from './helpers/formToJSON.js';
import spread from './helpers/spread.js';
import isAxiosError from './helpers/isAxiosError.js';
import HttpStatusCode from './helpers/HttpStatusCode.js';
import { getAdapter } from './adapters/adapters.js';
import { isHTMLForm } from './utils.js';

export const VERSION = '0.1.0';

function createInstance(defaultConfig) {
  const context = new Axios(defaultConfig);
  const instance = (configOrUrl, config) => context.request(configOrUrl, config);

  for (const key of Object.getOwnPropertyNames(Axios.prototype)) {
    if (key !== 'constructor') instance[key] = Axios.prototype[key].bind(context);
  }
  Object.defineProperty(instance, 'defaults', {
    get: () => context.defaults,
    set: value => {
      context.defaults = value;
    },
    enumerable: true,
  });
  instance.interceptors = context.interceptors;
  instance.create = instanceConfig => createInstance(mergeConfig(defaultConfig, instanceConfig));
  return instance;
}

const axios = createInstance(defaults);

axios.Axios = Axios;
axios.AxiosError = AxiosError;
axios.CanceledError = CanceledError;
axios.Cancel = CanceledError;
axios.CancelToken = CancelToken;
axios.isCancel = isCancel;
axios.VERSION = VERSION;
axios.toFormData = toFormData;
axios.all = promises => Promise.all(promises);
axios.spread = spread;
axios.isAxiosError = isAxiosError;
axios.mergeConfig = mergeConfig;
axios.AxiosHeaders = AxiosHeaders;
axios.formToJSON = thing => formDataToJSON(isHTMLForm(thing) ? new FormData(thing) : thing);
axios.getAdapter = getAdapter;
axios.HttpStatusCode = HttpStatusCode;
axios.default = axios;

export default axios;

export {
  axios,
  Axios,
  AxiosError,
  CanceledError,
  CanceledError as Cancel,
  CancelToken,
  isCancel,
  toFormData,
  spread,
  isAxiosError,
  mergeConfig,
  AxiosHeaders,
  getAdapter,
  HttpStatusCode,
};
export const all = axios.all;
export const formToJSON = axios.formToJSON;
