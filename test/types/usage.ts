// Compile-only check: code written for axios should type-check unchanged.
import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig, isAxiosError, AxiosHeaders, HttpStatusCode } from 'tree-app-request-package';

interface User { id: number; name: string }

const api = axios.create({ baseURL: '/api', timeout: 1000, headers: { 'X-App': 'tree' } });
api.defaults.headers.common['Authorization'] = 'Bearer x';

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  config.headers.Authorization = 'Bearer y';
  config.headers.set('X-Trace', '1');
  return config;
});
api.interceptors.response.use(
  (res: AxiosResponse) => res,
  (error: AxiosError) => Promise.reject(error),
);

async function main() {
  const { data } = await api.get<User[]>('/users', { params: { page: 1 } });
  const first: User = data[0];
  const created = await api.post<User>('/users', { name: 'Ann' });
  const id: number = created.data.id;
  await axios({ url: '/x', method: 'post', data: { a: 1 } });
  await axios('/x');
  const source = axios.CancelToken.source();
  source.cancel('stop');
  const controller = new AbortController();
  await axios.get('/x', { signal: controller.signal, responseType: 'blob' });
  try {
    await axios.get('/x');
  } catch (e) {
    if (isAxiosError<{ message: string }>(e)) {
      const msg: string | undefined = e.response?.data.message;
      const status: number | undefined = e.response?.status;
      if (e.code === AxiosError.ERR_NETWORK || status === HttpStatusCode.NotFound) console.log(msg);
    }
    if (axios.isCancel(e)) console.log('canceled');
  }
  const h = new AxiosHeaders({ a: '1' });
  h.setContentType('application/json');
  return [first, id, h];
}
main();
