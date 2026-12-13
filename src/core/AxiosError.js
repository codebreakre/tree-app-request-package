import { toJSONObject } from '../utils.js';

/** Error thrown for every failed request. Check `.code`, `.response`, `.config`, `.request`. */
export default class AxiosError extends Error {
  constructor(message, code, config, request, response) {
    super(message);
    this.name = 'AxiosError';
    this.isAxiosError = true;
    if (code) this.code = code;
    if (config) this.config = config;
    if (request) this.request = request;
    if (response) {
      this.response = response;
      this.status = response.status ?? null;
    }
  }

  toJSON() {
    return {
      message: this.message,
      name: this.name,
      stack: this.stack,
      config: toJSONObject(this.config),
      code: this.code,
      status: this.status,
    };
  }

  /** Wrap any error as an AxiosError, keeping the original as `.cause`. */
  static from(error, code, config, request, response, customProps) {
    const axiosError = new AxiosError(error && error.message, code || (error && error.code), config, request, response);
    axiosError.cause = error;
    axiosError.name = (error && error.name) || 'AxiosError';
    if (customProps) Object.assign(axiosError, customProps);
    return axiosError;
  }
}

for (const code of [
  'ERR_BAD_OPTION_VALUE',
  'ERR_BAD_OPTION',
  'ECONNABORTED',
  'ETIMEDOUT',
  'ERR_NETWORK',
  'ERR_FR_TOO_MANY_REDIRECTS',
  'ERR_DEPRECATED',
  'ERR_BAD_RESPONSE',
  'ERR_BAD_REQUEST',
  'ERR_CANCELED',
  'ERR_NOT_SUPPORT',
  'ERR_INVALID_URL',
]) {
  AxiosError[code] = code;
}
