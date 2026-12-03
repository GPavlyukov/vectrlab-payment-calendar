/* Демо-сервер: те же запросы и ответы, что у HTTP-сервиса 1С VL_МобильноеСогласование (/v1/...).
   Используется в демо-режиме приложения и в тестовом сервере (node mock_server.js). */
(function (root) {
  'use strict';

  function iso(d) { return d.toISOString().slice(0, 10); }
  function addDays(d, n) { const x = new Date(d); x.setDate(x.getDate() + n); return x; }

  function createMock(today) {
    const T = today ? new Date(today) : new Date();
    const d0 = iso(T), d1 = iso(addDays(T, 1)), d2 = iso(addDays(T, 2)), d3 = iso(addDays(T, 3));
    const acc = {
      sb: { id: 'a-sb', title: 'Сбербанк ··1086' },
      rs: { id: 'a-rs', title: 'Россельхозбанк ··0965' },
    };
    function row(id, number, date, vendor, purpose, article, a, amount, priority, part) {
      return { id, number, part: part || '', date, vendor, purpose, article, priority: priority || '',
        accountId: acc[a].id, account: acc[a].title, amount, decision: '', why: '',
        status: 'Согласована', statusName: 'Согласована', ppDate: date, pp: null };
    }
    const vat = (s) => (Math.round(s * 22 / 122 * 100) / 100).toFixed(2).replace('.', '-');
    const sumTxt = (s) => s.toFixed(2).replace('.', '-');
    const purp = (t, s) => `${t}. Сумма ${sumTxt(s)} руб. В т.ч. НДС (22%) ${vat(s)} руб.`;

    const registers = [
      {
        id: 'r-14', number: 'VL00-000014', created: d0 + 'T09:12:00', author: 'Иванова М. С.',
        org: 'ООО «Агрохолдинг Демо»', periodFrom: d1, periodTo: d3, status: 'НаСогласовании',
        comment: 'Оплаты на ближайшие три дня, приоритет — ГСМ и лизинг.',
        rows: [
          row('z-151', 'ЕР00-000151', d1, 'ООО «ЛизингАгро»', purp('Лизинговый платеж по договору № 118-Л за декабрь', 1240000), 'Лизинг', 'sb', 1240000, 'Высокий'),
          row('z-139', 'ЕР00-000139', d1, 'ООО «ЭнергоСбыт»', purp('Электроэнергия за октябрь, счет № 4471', 310000), 'Электроэнергия', 'sb', 310000, ''),
          row('z-140', 'ЕР00-000140', d2, 'ООО «АгроХим»', purp('Средства защиты растений по счету № 2210', 540000), 'Материалы', 'rs', 540000, ''),
          row('z-142', 'ЕР00-000142', d2, 'АО «Газпромнефть-Регион»', purp('Дизельное топливо, договор 77/ГСМ', 980000), 'ГСМ', 'sb', 980000, 'Высокий'),
          row('z-143', 'ЕР00-000143', d2, 'ООО «ТехноСервис»', purp('Ремонт комбайна Acros 595, акт № 88', 274500), 'Ремонт техники', 'rs', 274500, ''),
          row('z-145', 'ЕР00-000145', d3, 'ИП Сафонов А. В.', purp('Грузоперевозки зерна, ноябрь', 186000), 'Транспорт', 'sb', 186000, ''),
          row('z-146', 'ЕР00-000146', d3, 'ООО «СемТорг»', purp('Семена озимой пшеницы, счет № 51', 760000), 'Семена', 'rs', 760000, ''),
          row('z-147', 'ЕР00-000147', d3, 'ПАО «Ростелеком»', purp('Связь и интернет, декабрь', 23500), 'Связь', 'sb', 23500, ''),
          row('z-148', 'ЕР00-000148', d3, 'ООО «АгроСтрах»', purp('Страхование урожая, взнос 2 из 4', 376000), 'Страхование', 'sb', 376000, ''),
        ],
        balances: { 'a-sb': 99920000, 'a-rs': 83170000 },
      },
      {
        id: 'r-13', number: 'VL00-000013', created: iso(addDays(T, -1)) + 'T16:40:00', author: 'Иванова М. С.',
        org: 'ООО «Агрохолдинг Демо»', periodFrom: d0, periodTo: d0, status: 'НаСогласовании',
        comment: '',
        rows: [
          row('z-131', 'ЕР00-000131', d0, 'ООО «Водоканал»', purp('Водоснабжение, ноябрь', 64521), 'Коммунальные', 'sb', 64521, ''),
          row('z-133', 'ЕР00-000133', d0, 'ООО «ЗапчастьАгро»', purp('Запчасти для тракторов, счет № 908', 820000), 'Материалы', 'rs', 820000, ''),
          row('z-135', 'ЕР00-000135', d0, 'ФНС России', 'НДФЛ за ноябрь', 'Налоги', 'sb', 400000, 'Высокий'),
        ],
        balances: { 'a-sb': 101300000, 'a-rs': 84400000 },
      },
      {
        id: 'r-12', number: 'VL00-000012', created: iso(addDays(T, -3)) + 'T10:05:00', author: 'Иванова М. С.',
        org: 'ООО «Агрохолдинг Демо»', periodFrom: iso(addDays(T, -2)), periodTo: iso(addDays(T, -1)), status: 'УтвержденЧастично',
        decisionDate: iso(addDays(T, -3)) + 'T15:21:00', decisionComment: 'АгроСнаб — после сверки.',
        comment: 'Платежи на конец недели.',
        rows: [
          Object.assign(row('z-120', 'ЕР00-000120', iso(addDays(T, -2)), 'ООО «Элеватор»', purp('Хранение зерна, ноябрь', 415000), 'Хранение', 'sb', 415000, ''), { decision: 'ok' }),
          Object.assign(row('z-121', 'ЕР00-000121', iso(addDays(T, -2)), 'ООО «АгроСнаб»', purp('Удобрения, счет № 330', 1150000), 'Материалы', 'rs', 1150000, ''), { decision: 'no', why: 'Сначала сверка с поставщиком' }),
        ],
        balances: { 'a-sb': 97000000, 'a-rs': 82000000 },
      },
    ];
    const STATUS = { НаСогласовании: 'На согласовании', Утвержден: 'Утвержден', УтвержденЧастично: 'Утвержден частично', Возвращен: 'Возвращен' };
    const devices = {};          // id -> {key, state, user}
    const requests = {};         // requestId -> response
    const user = { id: 'u-1', name: 'Петров Сергей Николаевич' };
    let seq = 160;

    function title(r) { const d = r.created.slice(0, 10).split('-'); return `Реестр платежей № ${r.number} от ${d[2]}.${d[1]}.${d[0]}`; }
    function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return '"' + (h >>> 0).toString(16) + '"'; }
    function summary(r) {
      return {
        id: r.id, number: r.number, title: title(r), created: r.created, author: r.author, org: r.org,
        periodFrom: r.periodFrom, periodTo: r.periodTo, amount: r.rows.reduce((s, x) => s + x.amount, 0),
        count: r.rows.length, approved: r.rows.filter((x) => x.decision === 'ok').length,
        rejected: r.rows.filter((x) => x.decision === 'no').length, status: r.status, statusName: STATUS[r.status],
        decisionDate: r.decisionDate || '', comment: r.comment,
      };
    }
    function detail(r) {
      const accounts = [];
      const by = {};
      r.rows.forEach((x) => {
        if (!by[x.accountId]) { by[x.accountId] = { id: x.accountId, title: x.account, balance: r.balances[x.accountId] || 0, total: 0, after: 0 }; accounts.push(by[x.accountId]); }
        if (x.decision !== 'no') by[x.accountId].total += x.amount;
      });
      accounts.forEach((a) => { a.after = a.balance - a.total; });
      const c = r.created.slice(0, 10).split('-');
      return {
        id: r.id, title: title(r), status: r.status, statusName: STATUS[r.status], org: r.org,
        periodFrom: r.periodFrom, periodTo: r.periodTo, author: r.author, approver: user.name, comment: r.comment,
        created: `${c[2]}.${c[1]}.${c[0]}, ${r.created.slice(11, 16)}`, decisionComment: r.decisionComment || '',
        decisionDate: r.decisionDate ? r.decisionDate.replace('T', ' ').slice(0, 16) : '', currency: '₽',
        task: { id: 't-' + r.id, author: r.author, date: '', deadline: '', done: r.status !== 'НаСогласовании' },
        canApprove: r.status === 'НаСогласовании', rows: r.rows.map((x) => Object.assign({}, x)), accounts,
        payDays: (() => { const out = []; const v = new Date(); v.setHours(12); while (out.length < 40) { v.setDate(v.getDate() + 1); if (v.getDay() % 6) out.push(v.getFullYear() + '-' + String(v.getMonth() + 1).padStart(2, '0') + '-' + String(v.getDate()).padStart(2, '0')); } return out; })(),
      };
    }
    function shortNum(n) { let t = String(n).trim(); const p = t.lastIndexOf('-'); if (p >= 0) t = t.slice(p + 1); return t.replace(/^0+(?=\d)/, ''); }

    function err(status, code, message) { return { status, body: { error: code, message } }; }
    function auth(h, activation) {
      const id = (h['x-vl-device'] || '').toLowerCase();
      const a = h.authorization || '';
      const key = (h['x-vl-key'] || (a.toLowerCase().startsWith('bearer ') ? a.slice(7) : '')).trim();
      const d = devices[id];
      if (!id || !key) return err(401, 'unauthorized', 'Устройство не подключено. Отсканируйте QR-код в настройках платежного календаря.');
      if (!d || d.key !== key) return err(401, 'unauthorized', 'Ключ устройства неверный. Подключите устройство заново по QR-коду.');
      if (d.state === 'revoked') return err(401, 'revoked', 'Устройство отключено в 1С. Подключите его заново по QR-коду.');
      if (d.state === 'pending' && !activation) return err(401, 'not_activated', 'Устройство не активировано.');
      return { device: d, id };
    }
    function me(id) {
      return { user, device: id, isApprover: true, poll: { foreground: 20, background: 60, nightFrom: '21:00', nightTo: '07:00' },
        serverTime: new Date().toISOString().slice(0, 19), api: '1' };
    }

    function decide(r, body) {
      if (r.status !== 'НаСогласовании') return err(409, 'not_pending', 'Реестр уже не на согласовании: ' + STATUS[r.status] + '.');
      const rows = body.rows;
      if (!Array.isArray(rows) || !rows.length) return err(422, 'bad_request', 'Нет решений по строкам реестра.');
      const byId = {}; rows.forEach((x) => { byId[x.id] = x; });
      for (const x of r.rows) {
        const d = byId[x.id];
        if (!d || ['ok', 'no', 'part'].indexOf(d.v) < 0) return err(422, 'rejected', 'Нет решения по заявке №' + x.number);
        if (d.v === 'no' && !String(d.why || '').trim()) return err(422, 'bad_request', 'Для отклоненной заявки нужна причина.');
        if (d.v === 'part' && !(d.pay > 0 && d.pay < x.amount)) return err(422, 'rejected', 'Заявка №' + x.number + ': сумма к оплате должна быть меньше суммы заявки');
      }
      let ok = 0, no = 0, sum = 0; const parts = [];
      for (const x of r.rows) {
        const d = byId[x.id];
        if (d.v === 'no') { x.decision = 'no'; x.why = d.why; x.status = x.statusName = 'Согласована'; no++; continue; }
        if (d.v === 'part') {
          const rest = Math.round((x.amount - d.pay) * 100) / 100;
          const n = shortNum(x.number);
          parts.push(`№${n} — ${d.pay} сейчас, остаток ${rest} на ${d.restDate} (заявка ЕР00-000${++seq})`);
          x.purpose = x.purpose.replace(sumTxt(x.amount), sumTxt(d.pay)).replace(vat(x.amount), vat(d.pay));
          x.partNote = `${d.pay} из ${x.amount} сейчас, остаток ${rest} на ${d.restDate}`;
          x.amount = d.pay; x.part = '№' + n + '/1';
        }
        x.decision = 'ok'; x.why = ''; x.status = 'КОплате'; x.statusName = 'К оплате'; ok++; sum += x.amount;
      }
      r.status = no === 0 ? 'Утвержден' : ok === 0 ? 'Возвращен' : 'УтвержденЧастично';
      r.decisionComment = String(body.comment || '');
      r.decisionDate = new Date().toISOString().slice(0, 19);
      let text = `Утверждено ${ok} из ${ok + no} на ${sum.toLocaleString('ru-RU', { minimumFractionDigits: 2 })} руб.`;
      if (no) text += `, отклонено ${no}`;
      if (parts.length) text += '; оплата части: ' + parts.join('; ');
      return { status: 200, body: { status: r.status, statusName: STATUS[r.status], text, warning: '' } };
    }

    function handle(method, path, headers, body) {
      const h = {}; Object.keys(headers || {}).forEach((k) => { h[k.toLowerCase()] = headers[k]; });
      const q = path.indexOf('?'); const query = q >= 0 ? path.slice(q + 1) : ''; path = q >= 0 ? path.slice(0, q) : path;
      path = path.replace(/\/+$/, '').toLowerCase();
      if (method === 'GET' && path === '/v1/ping') return { status: 200, body: { ok: true, service: 'VectrLab · мобильное согласование (демо)', api: '1', time: new Date().toISOString().slice(0, 19) } };
      const activation = path === '/v1/devices/activate';
      const a = auth(h, activation);
      if (a.status) return a;
      if (activation && method === 'POST') { a.device.state = 'active'; a.device.info = body || {}; return { status: 200, body: me(a.id) }; }
      if (method === 'GET' && path === '/v1/me') return { status: 200, body: me(a.id) };
      const withEtag = (val) => { const e = hash(JSON.stringify(val)); if (h['if-none-match'] === e) return { status: 304, etag: e, body: null }; return { status: 200, etag: e, body: val }; };
      if (method === 'GET' && path === '/v1/registers') {
        const st = /state=recent/.test(query) ? 'recent' : 'pending';
        const qf = (query.match(/from=([\d-]{10})/) || [])[1] || '', qt = (query.match(/to=([\d-]{10})/) || [])[1] || '9999';
        const items = registers.filter((r) => (st === 'pending') === (r.status === 'НаСогласовании'))
          .map(summary).filter((x) => st === 'pending' || (x.created.slice(0, 10) >= qf && x.created.slice(0, 10) <= qt));
        if (st === 'recent') items.sort((x, y) => (y.decisionDate > x.decisionDate ? 1 : -1));
        return withEtag({ state: st, currency: '₽', items });
      }
      const m = path.match(/^\/v1\/registers\/([^/]+)(\/decision)?$/);
      if (m) {
        const r = registers.find((x) => x.id.toLowerCase() === m[1]);
        if (!r) return err(404, 'not_found', 'Реестр не найден.');
        if (!m[2] && method === 'GET') return withEtag(detail(r));
        if (m[2] && method === 'POST') {
          if (body && body.requestId && requests[body.requestId]) return requests[body.requestId];
          const res = decide(r, body || {});
          if (body && body.requestId && res.status === 200) requests[body.requestId] = res;
          return res;
        }
      }
      return err(404, 'not_found', 'Метод не найден: ' + method + ' ' + path);
    }

    return {
      handle,
      // Выпуск QR-кода, как в настройках платежного календаря
      issueDevice(baseUrl) {
        const id = 'd' + Math.random().toString(16).slice(2, 10) + '-demo';
        const key = Array.from({ length: 43 }, () => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'[Math.floor(Math.random() * 64)]).join('');
        devices[id] = { key, state: 'pending', user };
        return `vlpay://connect?u=${encodeURIComponent(baseUrl)}&d=${id}&k=${key}`;
      },
      revoke(id) { if (devices[id]) devices[id].state = 'revoked'; },
      // Новый реестр «приходит» в демо через некоторое время
      addRegister() {
        const r = {
          id: 'r-15', number: 'VL00-000015', created: d0 + 'T11:05:00', author: 'Иванова М. С.', org: 'ООО «Агрохолдинг Демо»',
          periodFrom: d1, periodTo: d1, status: 'НаСогласовании', comment: 'Срочно: аванс подрядчику по сушилке.',
          rows: [row('z-150', 'ЕР00-000150', d1, 'ООО «СушМаш»', purp('Аванс 30% по договору поставки зерносушилки', 1350000), 'Оборудование', 'sb', 1350000, 'Высокий')],
          balances: { 'a-sb': 99920000 },
        };
        if (!registers.find((x) => x.id === r.id)) registers.push(r);
      },
    };
  }

  root.VLMock = { createMock };
  if (typeof module !== 'undefined') module.exports = { createMock };
})(typeof window !== 'undefined' ? window : globalThis);
