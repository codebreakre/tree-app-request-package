// Case-insensitive header map. Headers are stored as own properties, so both
// `headers.Authorization = 'x'` and `headers.set('Authorization', 'x')` work.

import { findKey, isArray, isFunction, isPlainObject, isRegExp, isString, isObject } from '../utils.js';

const normalizeHeader = header => header && String(header).trim().toLowerCase();

function normalizeValue(value) {
  if (value === false || value == null) return value;
  return isArray(value) ? value.map(normalizeValue) : String(value).replace(/[\r\n]+$/, '');
}

const isValidHeaderName = str => /^[-_a-zA-Z0-9^`|~,!#$%&'*+.]+$/.test(str.trim());

function parseRawHeaders(raw) {
  const parsed = {};
  for (const line of raw.split('\n')) {
    const i = line.indexOf(':');
    const key = line.substring(0, i).trim().toLowerCase();
    const val = line.substring(i + 1).trim();
    if (!key) continue;
    if (key === 'set-cookie') (parsed[key] ||= []).push(val);
    else parsed[key] = parsed[key] ? parsed[key] + ', ' + val : val;
  }
  return parsed;
}

function parseTokens(str) {
  const tokens = Object.create(null);
  const re = /([^\s,;=]+)\s*(?:=\s*([^,;]+))?/g;
  let m;
  while ((m = re.exec(str))) tokens[m[1]] = m[2];
  return tokens;
}

function matchHeaderValue(context, value, header, filter, isHeaderNameFilter) {
  if (isFunction(filter)) return filter.call(context, value, header);
  if (isHeaderNameFilter) value = header;
  if (!isString(value)) return false;
  if (isString(filter)) return value.includes(filter);
  if (isRegExp(filter)) return filter.test(value);
  return false;
}

const formatHeader = header =>
  header.trim().toLowerCase().replace(/([a-z\d])(\w*)/g, (_, char, rest) => char.toUpperCase() + rest);

export default class AxiosHeaders {
  constructor(headers) {
    if (headers) this.set(headers);
  }

  /**
   * set(name, value, rewrite?) or set({ name: value }, rewrite?) or set(rawHeaderString).
   * rewrite: true always overwrites, false never overwrites, undefined overwrites unless the value is `false`.
   */
  set(header, valueOrRewrite, rewrite) {
    const setOne = (value, name, rw) => {
      const lower = normalizeHeader(name);
      if (!lower) throw new Error('header name must be a non-empty string');
      const key = findKey(this, lower);
      if (!key || this[key] === undefined || rw === true || (rw === undefined && this[key] !== false)) {
        this[key || String(name).trim()] = normalizeValue(value);
      }
    };
    const setMany = (entries, rw) => {
      for (const [name, value] of entries) setOne(value, name, rw);
    };

    if (header instanceof AxiosHeaders || isPlainObject(header)) setMany(Object.entries(header), valueOrRewrite);
    else if (isString(header) && (header = header.trim()) && !isValidHeaderName(header)) {
      setMany(Object.entries(parseRawHeaders(header)), valueOrRewrite);
    } else if (isObject(header) && isFunction(header[Symbol.iterator])) setMany(header, valueOrRewrite);
    else if (header != null) setOne(valueOrRewrite, header, rewrite);
    return this;
  }

  /** parser: true parses "a=1; b=2" into an object; a function or RegExp is applied to the value. */
  get(header, parser) {
    const key = header && findKey(this, header);
    if (!key) return undefined;
    const value = this[key];
    if (!parser) return value;
    if (parser === true) return parseTokens(value);
    if (isFunction(parser)) return parser.call(this, value, key);
    if (isRegExp(parser)) return parser.exec(value);
    throw new TypeError('parser must be boolean|regexp|function');
  }

  has(header, matcher) {
    const key = header && findKey(this, header);
    return !!(key && this[key] !== undefined && (!matcher || matchHeaderValue(this, this[key], key, matcher)));
  }

  delete(header, matcher) {
    let deleted = false;
    for (const name of [header].flat()) {
      const key = name && findKey(this, name);
      if (key && (!matcher || matchHeaderValue(this, this[key], key, matcher))) {
        delete this[key];
        deleted = true;
      }
    }
    return deleted;
  }

  clear(matcher) {
    let deleted = false;
    for (const key of Object.keys(this)) {
      if (!matcher || matchHeaderValue(this, this[key], key, matcher, true)) {
        delete this[key];
        deleted = true;
      }
    }
    return deleted;
  }

  /** Merge duplicate names; with format = true, also turn names into Title-Case. */
  normalize(format) {
    const seen = {};
    for (const [header, value] of Object.entries(this)) {
      const key = findKey(seen, header);
      if (key) {
        this[key] = normalizeValue(value);
        delete this[header];
        continue;
      }
      const normalized = format ? formatHeader(header) : String(header).trim();
      if (normalized !== header) delete this[header];
      this[normalized] = normalizeValue(value);
      seen[normalized] = true;
    }
    return this;
  }

  concat(...targets) {
    return AxiosHeaders.concat(this, ...targets);
  }

  /** Plain object of the headers that will be sent (null/undefined/false are left out). */
  toJSON(asStrings) {
    const obj = Object.create(null);
    for (const [header, value] of Object.entries(this)) {
      if (value != null && value !== false) obj[header] = asStrings && isArray(value) ? value.join(', ') : value;
    }
    return obj;
  }

  [Symbol.iterator]() {
    return Object.entries(this.toJSON())[Symbol.iterator]();
  }

  toString() {
    return Object.entries(this.toJSON())
      .map(([header, value]) => header + ': ' + value)
      .join('\n');
  }

  getSetCookie() {
    return this.get('set-cookie') || [];
  }

  get [Symbol.toStringTag]() {
    return 'AxiosHeaders';
  }

  static from(thing) {
    return thing instanceof this ? thing : new this(thing);
  }

  static concat(first, ...targets) {
    const computed = new this(first);
    for (const target of targets) computed.set(target);
    return computed;
  }

  /** Adds getX / setX / hasX helpers, e.g. getContentType(). */
  static accessor(header) {
    for (const name of [header].flat()) {
      const suffix = formatHeader(name).replace(/-/g, '');
      Object.defineProperty(this.prototype, 'get' + suffix, {
        value(parser) {
          return this.get(name, parser);
        },
        configurable: true,
      });
      Object.defineProperty(this.prototype, 'set' + suffix, {
        value(value, rewrite) {
          return this.set(name, value, rewrite);
        },
        configurable: true,
      });
      Object.defineProperty(this.prototype, 'has' + suffix, {
        value(matcher) {
          return this.has(name, matcher);
        },
        configurable: true,
      });
    }
    return this;
  }
}

AxiosHeaders.accessor(['Content-Type', 'Content-Length', 'Accept', 'Accept-Encoding', 'User-Agent', 'Authorization']);
