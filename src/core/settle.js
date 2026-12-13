import AxiosError from './AxiosError.js';

/** Resolve the response, or throw if validateStatus rejects its status. */
export default function settle(response) {
  const validateStatus = response.config.validateStatus;
  if (!response.status || !validateStatus || validateStatus(response.status)) return response;
  throw new AxiosError(
    'Request failed with status code ' + response.status,
    [AxiosError.ERR_BAD_REQUEST, AxiosError.ERR_BAD_RESPONSE][Math.floor(response.status / 100) - 4],
    response.config,
    response.request,
    response,
  );
}
