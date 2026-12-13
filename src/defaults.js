import AxiosHeaders from './core/AxiosHeaders.js';
import AxiosError from './core/AxiosError.js';
import toFormData from './helpers/toFormData.js';
import formToJSON from './helpers/formToJSON.js';
import {
  isArrayBuffer, isArrayBufferView, isBlob, isFile, isFileList, isFormData, isHTMLForm,
  isObject, isReadableStream, isResponse, isString, isURLSearchParams,
} from './utils.js';

function stringifySafely(rawValue) {
  if (isString(rawValue)) {
    try {
      JSON.parse(rawValue);
      return rawValue.trim();
    } catch (e) {
      if (e.name !== 'SyntaxError') throw e;
    }
  }
  return JSON.stringify(rawValue);
}

function toURLEncodedForm(data) {
  const params = new URLSearchParams();
  toFormData(data, params);
  return params.toString();
}

const defaults = {
  transitional: {
    silentJSONParsing: true,
    forcedJSONParsing: true,
    clarifyTimeoutError: false,
  },

  adapter: ['fetch'],

  transformRequest: [
    function transformRequest(data, headers) {
      const contentType = headers.getContentType() || '';
      const hasJSONContentType = contentType.includes('application/json');

      if (isHTMLForm(data)) data = new FormData(data);
      if (isFormData(data)) return hasJSONContentType ? JSON.stringify(formToJSON(data)) : data;

      if (isArrayBuffer(data) || isArrayBufferView(data) || isReadableStream(data) || isFile(data) || isBlob(data)) {
        if (isBlob(data) && data.type) headers.setContentType(data.type, false);
        return data;
      }
      if (isURLSearchParams(data)) {
        headers.setContentType('application/x-www-form-urlencoded;charset=utf-8', false);
        return data.toString();
      }

      const isObjectPayload = isObject(data);
      if (isObjectPayload) {
        if (contentType.includes('application/x-www-form-urlencoded')) return toURLEncodedForm(data);
        if (isFileList(data) || contentType.includes('multipart/form-data')) {
          return toFormData(isFileList(data) ? { 'files[]': data } : data, new FormData(), this.formSerializer);
        }
      }

      if (isObjectPayload || hasJSONContentType) {
        headers.setContentType('application/json', false);
        return stringifySafely(data);
      }
      return data;
    },
  ],

  transformResponse: [
    function transformResponse(data) {
      const transitional = this.transitional || defaults.transitional;
      const forcedJSONParsing = transitional && transitional.forcedJSONParsing;
      const JSONRequested = this.responseType === 'json';

      if (isResponse(data) || isReadableStream(data)) return data;

      if (data && isString(data) && ((forcedJSONParsing && !this.responseType) || JSONRequested)) {
        const silentJSONParsing = transitional && transitional.silentJSONParsing;
        const strictJSONParsing = !silentJSONParsing && JSONRequested;
        try {
          return JSON.parse(data, this.parseReviver);
        } catch (e) {
          if (strictJSONParsing) {
            if (e.name === 'SyntaxError') throw AxiosError.from(e, AxiosError.ERR_BAD_RESPONSE, this, null, this.response);
            throw e;
          }
        }
      }
      return data;
    },
  ],

  timeout: 0,
  xsrfCookieName: 'XSRF-TOKEN',
  xsrfHeaderName: 'X-XSRF-TOKEN',
  maxContentLength: -1,
  maxBodyLength: -1,

  env: {
    FormData: globalThis.FormData,
    Blob: globalThis.Blob,
  },

  validateStatus(status) {
    return status >= 200 && status < 300;
  },

  headers: {
    common: {
      Accept: 'application/json, text/plain, */*',
      'Content-Type': undefined,
    },
  },
};

for (const method of ['delete', 'get', 'head', 'post', 'put', 'patch']) defaults.headers[method] = {};

export default defaults;
export { AxiosHeaders };
