export const isAbsoluteURL = url => /^([a-z][a-z\d+\-.]*:)?\/\//i.test(url);

export const combineURLs = (baseURL, relativeURL) =>
  relativeURL ? baseURL.replace(/\/?\/$/, '') + '/' + relativeURL.replace(/^\/+/, '') : baseURL;

/** Prefix `requestedURL` with `baseURL` unless it is already absolute. */
export default function buildFullPath(baseURL, requestedURL, allowAbsoluteUrls) {
  const isRelative = !isAbsoluteURL(requestedURL);
  if (baseURL && (isRelative || allowAbsoluteUrls === false)) return combineURLs(baseURL, requestedURL);
  return requestedURL;
}
