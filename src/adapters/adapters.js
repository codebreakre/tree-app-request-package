import fetchAdapter from './fetch.js';
import AxiosError from '../core/AxiosError.js';
import { isFunction, isString } from '../utils.js';

const knownAdapters = { fetch: fetchAdapter };

/** Pick an adapter: a function, a name ('fetch'), or a list of them (first one available wins). */
export function getAdapter(adapters) {
  adapters = [adapters].flat();
  const rejected = [];
  for (const candidate of adapters) {
    const adapter = isString(candidate) ? knownAdapters[candidate.toLowerCase()] : candidate;
    if (isFunction(adapter)) return adapter;
    rejected.push(candidate);
  }
  throw new AxiosError(
    `There is no suitable adapter to dispatch the request: ${rejected.map(a => `'${a}'`).join(', ')} is not available`,
    AxiosError.ERR_NOT_SUPPORT,
  );
}

export default { getAdapter, adapters: knownAdapters };
