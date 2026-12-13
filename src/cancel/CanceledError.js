import AxiosError from '../core/AxiosError.js';

/** Thrown when a request is canceled (AbortController signal or CancelToken). */
export default class CanceledError extends AxiosError {
  constructor(message, config, request) {
    super(message == null ? 'canceled' : message, AxiosError.ERR_CANCELED, config, request);
    this.name = 'CanceledError';
    this.__CANCEL__ = true;
  }
}
