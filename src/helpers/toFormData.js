// Flatten nested objects into FormData-style keys: user[name], tags[], files[0], ...

import {
  endsWith, isArray, isArrayBuffer, isArrayBufferView, isBoolean, isDate, isFileList,
  isFunction, isObject, isPlainObject, isString, isUndefined,
} from '../utils.js';

const isVisitable = thing => isPlainObject(thing) || isArray(thing);
const removeBrackets = key => (endsWith(key, '[]') ? String(key).slice(0, -2) : key);
const isFlatArray = arr => isArray(arr) && !arr.some(isVisitable);

function renderKey(path, key, dots) {
  if (!path) return key;
  return path
    .concat(key)
    .map((token, i) => {
      token = removeBrackets(token);
      return !dots && i ? '[' + token + ']' : token;
    })
    .join(dots ? '.' : '');
}

/**
 * options.indexes: false (default) -> `arr[]`, true -> `arr[0]`, null -> `arr`.
 * options.dots: use `a.b` instead of `a[b]`. options.metaTokens: keep the `{}` suffix.
 * options.visitor(value, key, path, helpers): custom serializer for one value.
 */
export default function toFormData(obj, formData, options) {
  if (!isObject(obj)) throw new TypeError('target must be an object');
  formData = formData || new FormData();
  options = { metaTokens: true, dots: false, indexes: false, ...options };

  const { metaTokens, dots, indexes } = options;
  const visitor = options.visitor || defaultVisitor;

  function convertValue(value) {
    if (value === null) return '';
    if (isDate(value)) return value.toISOString();
    if (isBoolean(value)) return value.toString();
    if (isArrayBuffer(value) || isArrayBufferView(value)) return new Blob([value]);
    return value;
  }

  function defaultVisitor(value, key, path) {
    let arr = value;
    if (value && !path && typeof value === 'object') {
      if (endsWith(key, '{}')) {
        key = metaTokens ? key : key.slice(0, -2);
        value = JSON.stringify(value);
      } else if (
        (isArray(value) && isFlatArray(value)) ||
        ((isFileList(value) || endsWith(key, '[]')) && (arr = Array.from(value)))
      ) {
        key = removeBrackets(key);
        arr.forEach((el, index) => {
          if (isUndefined(el) || el === null) return;
          const name = indexes === true ? renderKey([key], index, dots) : indexes === null ? key : key + '[]';
          formData.append(name, convertValue(el));
        });
        return false;
      }
    }
    if (isVisitable(value)) return true;
    formData.append(renderKey(path, key, dots), convertValue(value));
    return false;
  }

  const stack = [];
  const helpers = { defaultVisitor, convertValue, isVisitable };

  function build(value, path) {
    if (isUndefined(value)) return;
    if (stack.includes(value)) throw new Error('Circular reference detected in ' + path.join('.'));
    stack.push(value);
    const keys = isArray(value) ? value.keys() : Object.keys(value);
    for (const key of keys) {
      const el = value[key];
      const result =
        !(isUndefined(el) || el === null) &&
        visitor.call(formData, el, isString(key) ? key.trim() : key, path, helpers);
      if (result === true) build(el, path ? path.concat(key) : [key]);
    }
    stack.pop();
  }

  if (!isFunction(formData.append)) throw new TypeError('formData must have an append method');
  build(obj);
  return formData;
}
