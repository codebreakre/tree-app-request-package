// Turn FormData with keys like `user[name]` and `tags[]` back into an object.

import { isArray, isFormData, isObject, hasOwnProp } from '../utils.js';

const parsePropPath = name => Array.from(name.matchAll(/\w+|\[(\w*)]/g), m => (m[0] === '[]' ? '' : m[1] || m[0]));

const arrayToObject = arr => Object.assign({}, arr);

export default function formToJSON(formData) {
  function buildPath(path, value, target, index) {
    let name = path[index++];
    if (name === '__proto__') return true;
    const isNumericKey = Number.isFinite(+name);
    const isLast = index >= path.length;
    name = !name && isArray(target) ? target.length : name;

    if (isLast) {
      if (hasOwnProp(target, name)) target[name] = [target[name], value];
      else target[name] = value;
      return !isNumericKey;
    }
    if (!target[name] || !isObject(target[name])) target[name] = [];
    const result = buildPath(path, value, target[name], index);
    if (result && isArray(target[name])) target[name] = arrayToObject(target[name]);
    return !isNumericKey;
  }

  if (isFormData(formData) && typeof formData.entries === 'function') {
    const obj = {};
    for (const [name, value] of formData.entries()) buildPath(parsePropPath(name), value, obj, 0);
    return obj;
  }
  return null;
}
