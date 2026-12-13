// A small local HTTP server the tests talk to.
import http from 'node:http';

export function startServer() {
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks).toString();
    const url = new URL(req.url, 'http://x');
    const send = (status, data, headers = { 'content-type': 'application/json' }) => {
      res.writeHead(status, headers);
      res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
    };

    switch (url.pathname) {
      case '/text':
        return send(200, 'hello', { 'content-type': 'text/plain' });
      case '/json-as-text':
        return send(200, '{"a":1}', { 'content-type': 'text/plain' });
      case '/bad-json':
        return send(200, '{oops', { 'content-type': 'application/json' });
      case '/empty':
        return send(204, '');
      case '/bytes':
        return send(200, Buffer.alloc(5000, 7), { 'content-type': 'application/octet-stream', 'content-length': '5000' });
      case '/cookies':
        res.setHeader('set-cookie', ['a=1', 'b=2']);
        return send(200, { ok: true });
      case '/slow':
        return setTimeout(() => send(200, { slow: true }), 300);
      default: {
        const m = url.pathname.match(/^\/status\/(\d+)$/);
        if (m) return send(+m[1], { code: +m[1] });
        return send(200, { method: req.method, url: req.url, headers: req.headers, body });
      }
    }
  });
  return new Promise(resolve => {
    server.listen(0, '127.0.0.1', () => {
      const base = `http://127.0.0.1:${server.address().port}`;
      resolve({
        base,
        close: () => {
          server.closeAllConnections();
          server.close();
        },
      });
    });
  });
}
