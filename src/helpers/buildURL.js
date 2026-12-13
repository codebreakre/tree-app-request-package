import toFormData from './toFormData.js';
import { isFunction, isURLSearchParams } from '../utils.js';

// Like encodeURIComponent, but keeps : $ , [ ] readable and spaces as +.
export function encode(val) {
  return encodeURIComponent(val)
    .replace(/%3A/gi, ':')
    .replace(/%24/g, '$')
    .replace(/%2C/gi, ',')
    .replace(/%20/g, '+')
    .replace(/%5B/gi, '[')
    .replace(/%5D/gi, ']');
}

function serializeParams(params, options, encoder) {
  const pairs = [];
  toFormData(params, { append: (name, value) => pairs.push([name, value]) }, options);
  return pairs.map(([name, value]) => encoder(name) + '=' + encoder(value)).join('&');
}

/**
 * Append `params` to `url`. `options` is a function (params) => string, or
 * { serialize, encode, indexes, dots }.
 */
export default function buildURL(url, params, options) {
  if (!params) return url;
  if (isFunction(options)) options = { serialize: options };
  const encoder = (options && options.encode) || encode;

  let serialized;
  if (options && isFunction(options.serialize)) serialized = options.serialize(params, options);
  else if (isURLSearchParams(params)) serialized = params.toString();
  else serialized = serializeParams(params, options, encoder);

  if (serialized) {
    const hash = url.indexOf('#');
    if (hash !== -1) url = url.slice(0, hash);
    url += (url.includes('?') ? '&' : '?') + serialized;
  }
  return url;
}
