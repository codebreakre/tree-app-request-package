export default class InterceptorManager {
  constructor() {
    this.handlers = [];
  }

  /**
   * Add an interceptor. Returns an id for eject().
   * options.synchronous: run without waiting a tick; options.runWhen(config): skip when it returns false.
   */
  use(fulfilled, rejected, options) {
    this.handlers.push({
      fulfilled,
      rejected,
      synchronous: options ? options.synchronous : false,
      runWhen: options ? options.runWhen : null,
    });
    return this.handlers.length - 1;
  }

  eject(id) {
    if (this.handlers[id]) this.handlers[id] = null;
  }

  clear() {
    this.handlers = [];
  }

  forEach(fn) {
    for (const h of this.handlers) if (h !== null) fn(h);
  }
}
