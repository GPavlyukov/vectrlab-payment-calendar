// Стенд: node mock_server.js [порт] — отдает интерфейс и демо-сервис /hs/vlpay/v1/... (как публикация 1С)
const http = require('http'), fs = require('fs'), path = require('path');
const { createMock } = require('./web/mock.js');
const mock = createMock();
const port = Number(process.argv[2] || 8765);
const base = `http://127.0.0.1:${port}/hs/vlpay`;
http.createServer((req, res) => {
  if (req.url === '/issue') { res.end(mock.issueDevice(base)); return; }
  if (req.url.startsWith('/revoke/')) { mock.revoke(req.url.slice(8)); res.end('ok'); return; }
  if (req.url.startsWith('/hs/vlpay/')) {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const r = mock.handle(req.method, req.url.slice('/hs/vlpay'.length), req.headers, body ? JSON.parse(body) : null);
      const h = { 'Content-Type': 'application/json; charset=utf-8' };
      if (r.etag) h.ETag = r.etag;
      res.writeHead(r.status, h); res.end(r.status === 304 ? '' : JSON.stringify(r.body));
    });
    return;
  }
  const f = path.join(__dirname, 'web', req.url.split('?')[0] === '/' ? 'index.html' : req.url.split('?')[0]);
  if (!f.startsWith(path.join(__dirname, 'web')) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'Content-Type': f.endsWith('.js') ? 'text/javascript' : f.endsWith('.css') ? 'text/css' : 'text/html; charset=utf-8' });
  fs.createReadStream(f).pipe(res);
}).listen(port, () => console.log('стенд', `http://127.0.0.1:${port}/`, 'QR-ссылка: /issue'));
