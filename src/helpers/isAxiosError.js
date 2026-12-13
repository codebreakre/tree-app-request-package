import { isObject } from '../utils.js';

export default function isAxiosError(payload) {
  return isObject(payload) && payload.isAxiosError === true;
}
