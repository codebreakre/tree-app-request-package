import CanceledError from './CanceledError.js';

/**
 * Legacy cancellation (prefer AbortController + `signal`).
 *
 * const source = CancelToken.source();
 * axios.get('/user', { cancelToken: source.token });
 * source.cancel('Operation canceled by the user.');
 */
export default class CancelToken {
  constructor(executor) {
    if (typeof executor !== 'function') throw new TypeError('executor must be a function.');

    let resolvePromise;
    this.promise = new Promise(resolve => {
      resolvePromise = resolve;
    });
    this._listeners = [];

    executor((message, config, request) => {
      if (this.reason) return; // already canceled
      this.reason = new CanceledError(message, config, request);
      const listeners = this._listeners;
      this._listeners = null;
      for (const listener of listeners) listener(this.reason);
      resolvePromise(this.reason);
    });
  }

  throwIfRequested() {
    if (this.reason) throw this.reason;
  }

  subscribe(listener) {
    if (this.reason) {
      listener(this.reason);
      return;
    }
    this._listeners.push(listener);
  }

  unsubscribe(listener) {
    if (!this._listeners) return;
    const i = this._listeners.indexOf(listener);
    if (i !== -1) this._listeners.splice(i, 1);
  }

  toAbortSignal() {
    const controller = new AbortController();
    const abort = err => controller.abort(err);
    this.subscribe(abort);
    controller.signal.unsubscribe = () => this.unsubscribe(abort);
    return controller.signal;
  }

  static source() {
    let cancel;
    const token = new CancelToken(c => {
      cancel = c;
    });
    return { token, cancel };
  }
}
