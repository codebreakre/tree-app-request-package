// Small type checks and object helpers shared by the whole library.

const { toString } = Object.prototype;
const kindOf = v => toString.call(v).slice(8, -1);

export const isUndefined = v => typeof v === 'undefined';
export const isString = v => typeof v === 'string';
export const isNumber = v => typeof v === 'number';
export const isBoolean = v => v === true || v === false;
export const isFunction = v => typeof v === 'function';
export const isObject = v => v !== null && typeof v === 'object';
export const isArray = Array.isArray;
export const isDate = v => kindOf(v) === 'Date';
export const isRegExp = v => kindOf(v) === 'RegExp';
export const isArrayBuffer = v => kindOf(v) === 'ArrayBuffer';
export const isArrayBufferView = v => typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView(v);
export const isBlob = v => typeof Blob !== 'undefined' && v instanceof Blob;
export const isFile = v => typeof File !== 'undefined' && v instanceof File;
export const isFileList = v => kindOf(v) === 'FileList';
export const isFormData = v => typeof FormData !== 'undefined' && v instanceof FormData;
export const isURLSearchParams = v => typeof URLSearchParams !== 'undefined' && v instanceof URLSearchParams;
export const isReadableStream = v => typeof ReadableStream !== 'undefined' && v instanceof ReadableStream;
export const isResponse = v => typeof Response !== 'undefined' && v instanceof Response;
export const isHTMLForm = v => typeof HTMLFormElement !== 'undefined' && v instanceof HTMLFormElement;

export function isPlainObject(v) {
  if (!isObject(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return (
    (proto === null || proto === Object.prototype || Object.getPrototypeOf(proto) === null) &&
    !(Symbol.toStringTag in v) &&
    !(Symbol.iterator in v)
  );
}

export const endsWith = (str, search) => String(str).endsWith(search);
export const hasOwnProp = (obj, prop) => Object.prototype.hasOwnProperty.call(obj, prop);

/** Find an existing key in `obj` that matches `key` case-insensitively. */
export function findKey(obj, key) {
  key = String(key).toLowerCase();
  for (const k of Object.keys(obj)) if (k.toLowerCase() === key) return k;
  return null;
}

/** Deep-merge plain objects; arrays are copied, undefined values are skipped. */
export function merge(caseless, ...objs) {
  const result = {};
  for (const obj of objs) {
    if (!obj) continue;
    for (const key of Object.keys(obj)) {
      const val = obj[key];
      const target = (caseless && findKey(result, key)) || key;
      if (isPlainObject(result[target]) && isPlainObject(val)) result[target] = merge(false, result[target], val);
      else if (isPlainObject(val)) result[target] = merge(false, {}, val);
      else if (isArray(val)) result[target] = val.slice();
      else if (!isUndefined(val)) result[target] = val;
    }
  }
  return result;
}

/** Turn config-like objects into plain JSON-safe data (used by AxiosError#toJSON). */
export function toJSONObject(obj) {
  const stack = [];
  const visit = (source, depth) => {
    if (isObject(source)) {
      if (stack.includes(source)) return undefined;
      if (!('toJSON' in source)) {
        stack[depth] = source;
        const target = isArray(source) ? [] : {};
        for (const key of Object.keys(source)) {
          const value = visit(source[key], depth + 1);
          if (!isUndefined(value)) target[key] = value;
        }
        stack[depth] = undefined;
        return target;
      }
    }
    return source;
  };
  return visit(obj, 0);
}

/** UTF-8 safe base64, for Basic auth. */
export function base64(str) {
  let bin = '';
  for (const b of new TextEncoder().encode(str)) bin += String.fromCharCode(b);
  return btoa(bin);
}
