/* VectrLab Согласование — интерфейс мобильного приложения.
   Работает в трех режимах:
     native — внутри Android-приложения: сеть, VPN, камера, голос и ключ устройства — в нативной части (window.VLNative);
     http   — в браузере против сервиса по адресу из QR-ссылки (проверка на стенде);
     demo   — в браузере на демо-данных (VLMock), без сервера. */
(function () {
  'use strict';

  const VERSION = '0.9.12';
  const $ = (s, r) => (r || document).querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const nf = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 });
  const nf2 = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const money = (v, cur) => { const r = Math.round(v * 100) / 100; return (Number.isInteger(r) ? nf : nf2).format(r) + ' ' + (cur || '₽'); };
  function short(v, cur) {
    const a = Math.abs(v);
    if (a >= 1e6) return (v / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: 2 }) + ' млн ' + (cur || '₽');
    if (a >= 1e4) return Math.round(v / 1e3).toLocaleString('ru-RU') + ' тыс. ' + (cur || '₽');
    return money(v, cur);
  }
  const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
  const MONG = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
  const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const pd = (s) => { const [y, m, d] = String(s).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const dm = (s) => { const d = pd(s); return `${d.getDate()} ${MON[d.getMonth()]}`; };
  const dmy = (s) => { const d = pd(s); return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`; };
  const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = () => isoD(new Date());
  const addDays = (s, n) => { const d = pd(s); d.setDate(d.getDate() + n); return isoD(d); };
  const DOW = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];
  /* Платежные дни для остатка: из 1С (payDays — рабочие дни по производственному календарю), иначе Пн–Пт */
  const payDaysAfter = (d) => {
    let list = (S.reg && S.reg.payDays && S.reg.payDays.length) ? S.reg.payDays.slice() : null;
    if (!list) { list = []; let v = today(); while (list.length < 60) { v = addDays(v, 1); const w = pd(v).getDay(); if (w !== 0 && w !== 6) list.push(v); } }
    return list.filter((x) => x > d && x >= today());
  };
  const parseMoney = (t) => { const v = Number(String(t || '').replace(/[\s\u00a0]/g, '').replace(',', '.')); return isFinite(v) ? Math.round(v * 100) / 100 : NaN; };
  const moneyText = (v) => (Math.round(v * 100) / 100).toFixed(2).replace(/\.00$/, '').replace('.', ',');
  const plural = (n, a, b, c) => { const m10 = n % 10, m100 = n % 100; return m10 === 1 && m100 !== 11 ? a : m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20) ? b : c; };
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'r' + Date.now().toString(16) + Math.random().toString(16).slice(2));
  const shortNum = (n) => { let t = String(n).trim(); const p = t.lastIndexOf('-'); if (p >= 0) t = t.slice(p + 1); return t.replace(/^0+(?=\d)/, ''); };

  /* Пересчет сумм в назначении платежа — предпросмотр того, что сделает 1С при разделении
     (тот же порядок, что ПересчитатьНазначение: сумма и НДС в написаниях 206610-73, 206 610,73 …). */
  function vatRate(text) { const m = /НДС[^%\d]{0,12}\(?\s*(\d{1,2})\s*%/i.exec(text || ''); return m ? Number(m[1]) : 0; }
  function numForms(v) {
    const [i, f] = (Math.round(v * 100) / 100).toFixed(2).split('.');
    const g = i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
    return [i + '-' + f, i + ',' + f, i + '.' + f, g + ',' + f, g + '-' + f, g + '.' + f];
  }
  function recalcPurpose(text, oldSum, newSum) {
    if (!text) return { text: '', changed: false };
    const pairs = [[oldSum, newSum]];
    const r = vatRate(text);
    if (r) {
      const ov = Math.round(oldSum * r / (100 + r) * 100) / 100, nv = Math.round(newSum * r / (100 + r) * 100) / 100;
      pairs.push([ov, nv], [ov + 0.01, nv], [ov - 0.01, nv]);
    }
    let out = text; const vals = []; let n = 0;
    pairs.forEach(([o, nw]) => {
      if (!o || o === nw) return;
      const of = numForms(o), nfm = numForms(nw);
      of.forEach((form, k) => {
        const re = new RegExp('(^|[^\\d])' + form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\d])', 'g');
        out = out.replace(re, (m, pre) => { vals.push(nfm[k]); n++; return pre + '\u0001' + (vals.length - 1) + '\u0002'; });
      });
    });
    out = out.replace(/\u0001(\d+)\u0002/g, (m, i) => '\u0003' + vals[Number(i)] + '\u0004');
    return { text: out, changed: n > 0 };
  }
  const markPurpose = (t) => esc(t).replace(/\u0003/g, '<mark>').replace(/\u0004/g, '</mark>');
  const plainPurpose = (t) => String(t).replace(/[\u0003\u0004]/g, '');

  /* ---------- нативный мост ---------- */
  const native = window.VLNative || null;
  const pending = {};
  let seq = 0;
  function N(op, args) {
    return new Promise((resolve, reject) => {
      if (!native) { reject(new Error('no native')); return; }
      const id = 'c' + (++seq);
      pending[id] = { resolve, reject };
      native.call(JSON.stringify({ id, op, args: args || {} }));
    });
  }
  window.VL = {
    onNative(id, json) { const p = pending[id]; if (!p) return; delete pending[id]; let r; try { r = JSON.parse(json); } catch (e) { r = { error: 'bad json' }; } p.resolve(r); },
    onEvent(name, json) { let d = {}; try { d = JSON.parse(json || '{}'); } catch (e) { /* пусто */ } onEvent(name, d); },
  };

  /* ---------- режимы и сеть ---------- */
  const Store = {
    get(k, def) { try { const v = localStorage.getItem('vl.' + k); return v == null ? def : JSON.parse(v); } catch (e) { return def; } },
    set(k, v) { try { localStorage.setItem('vl.' + k, JSON.stringify(v)); } catch (e) { /* хранилище недоступно */ } },
    del(k) { try { localStorage.removeItem('vl.' + k); } catch (e) { /* хранилище недоступно */ } },
  };
  let mock = null;
  const S = {
    mode: native ? 'native' : 'none', conn: null, me: null, vpn: { state: native ? 'unknown' : 'demo' },
    erp: 'unknown', lastSync: null, tab: 'pending', lists: { pending: null, recent: null }, etag: {},
    regId: null, reg: null, regEtag: null, screen: 'list', setupStep: 1, profile: null, err: '', sending: false, login1c: '', period: Store.get('period', null), refreshing: false,
    drafts: Store.get('drafts', {}), knownPending: null, loading: false,
  };

  async function api(method, path, body, etag) {
    if (S.mode === 'native') {
      const r = await N('http', { method, path, body: body ? JSON.stringify(body) : '', etag: etag || '' });
      if (r.error) throw Object.assign(new Error(r.error), { network: true });
      let b = null; try { b = r.body ? JSON.parse(r.body) : null; } catch (e) { b = null; }
      // Ответ не JSON (ошибка платформы 1С или веб-сервера) — показываем его текст, чтобы была видна причина
      if (!b && r.body && r.status >= 400) b = { error: 'raw', message: 'Ответ сервера ' + r.status + ': ' + String(r.body).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600) };
      return { status: r.status, body: b, etag: r.etag || '' };
    }
    if (S.mode === 'demo') {
      await new Promise((ok) => setTimeout(ok, 120));
      const h = { 'X-VL-Device': S.conn.device, 'X-VL-Key': S.conn.key };
      if (etag) h['If-None-Match'] = etag;
      const r = mock.handle(method, path, h, body ? JSON.parse(JSON.stringify(body)) : null);
      return { status: r.status, body: r.body ? JSON.parse(JSON.stringify(r.body)) : null, etag: r.etag || '' };
    }
    const h = { 'X-VL-Device': S.conn.device, 'X-VL-Key': S.conn.key };
    if (body) h['Content-Type'] = 'application/json';
    if (etag) h['If-None-Match'] = etag;
    let res;
    try { res = await fetch(S.conn.url + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' }); }
    catch (e) { throw Object.assign(new Error('Нет связи с сервисом'), { network: true }); }
    let b = null; if (res.status !== 304) { const t = await res.text(); try { b = t ? JSON.parse(t) : null; } catch (e) { b = res.status >= 400 ? { error: 'raw', message: 'Ответ сервера ' + res.status + ': ' + t.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600) } : null; } }
    return { status: res.status, body: b, etag: res.headers.get('ETag') || '' };
  }

  /** 401 от веб-сервера или платформы 1С (не от нашего сервиса): публикация требует вход в 1С. */
  const loginRejected = (r) => r.status === 401 && (!r.body || r.body.error === 'raw');
  const loginHint = () => S.login1c
    ? `Публикация 1С не приняла вход «${S.login1c}». Проверьте логин и пароль 1С в блоке «Вход в 1С».`
    : 'Публикация 1С требует вход. Укажите логин и пароль пользователя 1С в блоке «Вход в 1С» и повторите.';

  /* Временный вход в 1С (для теста, пока нет отдельной публикации без запроса пароля) */
  function loginHtml() {
    if (!native) return '';
    return `<div class="card"><div class="cap">Вход в 1С · временно, для теста</div>
      <p class="ro" style="margin:6px 0 10px">Нужен, пока публикация 1С запрашивает логин и пароль. В рабочей схеме поля остаются пустыми: вход выполняет сама публикация.</p>
      <div class="field"><label>Логин 1С</label><input id="login1c" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(S.login1c)}"></div>
      <div class="field" style="margin-top:8px"><label>Пароль 1С</label><input id="pass1c" type="password" autocomplete="off" placeholder="${S.login1c ? 'сохранен — введите, чтобы заменить' : ''}"></div>
      <div class="acts" style="margin-top:10px"><button class="btn small g" data-act="login-save">Сохранить</button>${S.login1c ? '<button class="btn small" data-act="login-clear">Очистить</button>' : ''}</div></div>`;
  }

  /** Дождаться подключения VPN (в приложении на Android); без профиля — сразу. */
  async function waitVpn(ms) {
    if (S.mode !== 'native') return true;
    const until = Date.now() + (ms || 20000);
    while (Date.now() < until) {
      const v = await N('vpnState').catch(() => ({ state: 'unknown' }));
      S.vpn = v;
      if (v.state === 'connected' || v.state === 'noprofile') return true;
      if (v.state === 'error') return false;
      await new Promise((ok) => setTimeout(ok, 500));
    }
    return false;
  }

  function parseConnect(link) {
    try {
      const t = String(link).trim();
      const q = t.slice(t.indexOf('?') + 1);
      const p = {};
      q.split('&').forEach((kv) => { const i = kv.indexOf('='); if (i > 0) p[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); });
      if (!/^vlpay:\/\/connect/i.test(t) || !p.u || !p.d || !p.k) return null;
      return { url: p.u.replace(/\/+$/, ''), device: p.d.toLowerCase(), key: p.k };
    } catch (e) { return null; }
  }

  function handleAuthError(r) {
    if (r.status === 401) {
      toast(r.body && r.body.message ? r.body.message : 'Устройство отключено. Подключите его заново.');
      forgetConnection(false);
      return true;
    }
    return false;
  }

  /* ---------- загрузка данных ---------- */
  /* Период списка «Решения» — по дате реестра; выбор хранится на устройстве */
  const PERIODS = [['week', 'Неделя'], ['month', 'Месяц'], ['quarter', 'Квартал'], ['year', 'Год'], ['custom', 'Даты']];
  function periodRange() {
    const p = S.period || { kind: 'month' };
    const t = today();
    if (p.kind === 'custom' && p.from && p.to) return { from: p.from <= p.to ? p.from : p.to, to: p.from <= p.to ? p.to : p.from };
    const days = { week: 7, quarter: 92, year: 366 }[p.kind] || 31;
    return { from: addDays(t, -days + 1), to: t };
  }
  function setPeriod(p) {
    S.period = p; Store.set('period', p);
    S.lists.recent = null; S.etag.recent = '';
    renderList(); loadList('recent');
  }
  function periodHtml() {
    const p = S.period || { kind: 'month' };
    const r = periodRange();
    const rc = S.lists.recent;
    const sum = rc && rc.items.length ? ` · ${rc.items.length} ${plural(rc.items.length, 'реестр', 'реестра', 'реестров')} на ${short(rc.items.reduce((a, x) => a + x.amount, 0))}` : '';
    return `<div class="period"><div class="chips">${PERIODS.map(([k, n]) => `<button data-act="period" data-k="${k}" class="${p.kind === k ? 'on' : ''}">${n}</button>`).join('')}</div>
      ${p.kind === 'custom' ? `<div class="pdates"><label>с <input type="date" id="pFrom" value="${esc(r.from)}" max="${today()}"></label><label>по <input type="date" id="pTo" value="${esc(r.to)}" max="${today()}"></label></div>` : ''}
      <div class="ro">Реестры от ${dmy(r.from)} по ${dmy(r.to)}${sum}</div></div>`;
  }

  async function loadList(state, silent) {
    if (!S.conn && S.mode !== 'native') return;
    try {
      const pr = state === 'recent' ? periodRange() : null;
      const r = await api('GET', '/v1/registers?state=' + state + (pr ? `&from=${pr.from}&to=${pr.to}` : ''), null, S.etag[state]);
      if (pr && (pr.from !== periodRange().from || pr.to !== periodRange().to)) return;   // период сменили, пока шел запрос
      S.erp = 'ok'; S.lastSync = new Date();
      if (handleAuthError(r)) return;
      if (r.status === 200) {
        S.lists[state] = r.body; S.etag[state] = r.etag;
        if (state === 'pending') notifyNew(r.body.items);
      } else if (r.status !== 304) { S.err = (r.body && r.body.message) || 'Ошибка сервиса ' + r.status; }
    } catch (e) {
      S.erp = 'bad';
      if (!silent) S.err = e.message;
    }
    renderList();
  }
  function notifyNew(items) {
    const ids = items.map((x) => x.id);
    if (S.knownPending) {
      const fresh = items.filter((x) => S.knownPending.indexOf(x.id) < 0);
      if (fresh.length) toast(`Новый реестр на согласование: ${fresh[0].number}, ${fresh[0].count} ${plural(fresh[0].count, 'заявка', 'заявки', 'заявок')} на ${short(fresh[0].amount)}`);
    }
    S.knownPending = ids;
  }
  async function openRegister(id, keepScroll) {
    S.regId = id; S.screen = 'list';
    if (!keepScroll) { S.reg = null; S.regEtag = null; }
    $('#app').classList.add('show-detail');
    renderList(); renderDetail();
    try {
      const r = await api('GET', '/v1/registers/' + encodeURIComponent(id), null, S.regEtag);
      S.erp = 'ok';
      if (handleAuthError(r)) return;
      if (r.status === 200) { S.reg = r.body; S.regEtag = r.etag; }
      else if (r.status !== 304) { S.reg = { error: (r.body && r.body.message) || 'Ошибка ' + r.status }; }
    } catch (e) { S.erp = 'bad'; S.reg = { error: 'Нет связи с ERP. Проверьте VPN и повторите.' }; }
    renderDetail(keepScroll);
  }
  function closeRegister() { $('#app').classList.remove('show-detail'); S.regId = null; S.reg = null; renderList(); }

  /* ---------- решения (черновик хранится на устройстве до отправки) ---------- */
  function draft() {
    if (!S.reg || !S.reg.id) return { rows: {}, comment: '' };
    if (!S.drafts[S.reg.id]) S.drafts[S.reg.id] = { rows: {}, comment: '' };
    return S.drafts[S.reg.id];
  }
  function saveDrafts() { Store.set('drafts', S.drafts); }
  function decided(row) { return S.reg.canApprove ? draft().rows[row.id] : (row.decision ? { v: row.decision, why: row.why } : null); }
  function totals() {
    let ok = 0, no = 0, part = 0, sumOk = 0, sumNo = 0, n = 0;
    S.reg.rows.forEach((x) => {
      const d = decided(x); if (!d) return; n++;
      if (d.v === 'ok') { ok++; sumOk += x.amount; } else if (d.v === 'part') { part++; sumOk += d.pay; } else if (d.v === 'no') { no++; sumNo += x.amount; }
    });
    return { ok, no, part, sumOk, sumNo, n, all: S.reg.rows.length };
  }
  function setDecision(id, val) { const d = draft(); if (val) d.rows[id] = val; else delete d.rows[id]; saveDrafts(); renderDetail(true); }

  async function sendDecision() {
    const d = draft(); const t = totals();
    if (t.n < t.all || S.sending) return;
    S.sending = true; renderSheet();
    const body = {
      requestId: d.requestId || (d.requestId = uuid()), comment: d.comment || '',
      rows: S.reg.rows.map((x) => { const v = d.rows[x.id]; return v.v === 'part' ? { id: x.id, v: 'part', pay: v.pay, restDate: v.restDate } : v.v === 'no' ? { id: x.id, v: 'no', why: v.why } : { id: x.id, v: 'ok' }; }),
    };
    saveDrafts();
    try {
      const r = await api('POST', '/v1/registers/' + encodeURIComponent(S.reg.id) + '/decision', body);
      S.sending = false;
      if (handleAuthError(r)) { closeSheet(); return; }
      if (r.status === 200) {
        delete S.drafts[S.reg.id]; saveDrafts(); closeSheet();
        toast('Решение отправлено. ' + (r.body.text || ''), 5000);
        if (r.body.warning) setTimeout(() => toast(r.body.warning, 5000), 5200);
        S.etag = {}; await loadList('pending', true); loadList('recent', true);
        openRegister(S.reg.id);
        return;
      }
      if (r.status === 409) { delete S.drafts[S.reg.id]; saveDrafts(); closeSheet(); toast(r.body.message, 5000); S.etag = {}; loadList('pending', true); openRegister(S.reg.id); return; }
      sheet.err = (r.body && r.body.message) || 'Сервис вернул ошибку ' + r.status; renderSheet();
    } catch (e) {
      S.sending = false; sheet.err = 'Нет связи с ERP — решение сохранено на устройстве, повторите отправку.'; renderSheet();
    }
  }

  /* ---------- отрисовка ---------- */
  const I = {
    back: '<svg class="ico" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
    list: '<svg class="ico" viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    gear: '<svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    mic: '<svg class="ico" viewBox="0 0 24 24"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>',
    refresh: '<svg class="ico" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6"/></svg>',
  };

  function statusChips() {
    const v = S.vpn.state;
    const vpn = S.mode === 'demo' ? '<span class="chip"><i class="dot wait"></i>Демо-режим</span>'
      : S.mode === 'http' ? '<span class="chip"><i class="dot ok"></i>Стенд</span>'
        : `<span class="chip" data-act="vpn"><i class="dot ${v === 'connected' ? 'ok' : v === 'connecting' ? 'wait' : 'bad'}"></i>${v === 'connected' ? 'VPN подключен' : v === 'connecting' ? 'VPN подключается…' : 'Нет VPN'}</span>`;
    const erp = `<span class="chip"><i class="dot ${S.erp === 'ok' ? 'ok' : S.erp === 'bad' ? 'bad' : ''}"></i>${S.erp === 'bad' ? 'ERP недоступна' : 'ERP на связи'}</span>`;
    const t = S.lastSync ? `<span class="chip">Обновлено в ${hm(S.lastSync)}</span>` : '';
    return vpn + erp + t;
  }

  function regCard(x, pendingTab) {
    const sel = S.regId === x.id ? ' sel' : '';
    const deadline = x.periodFrom === today() ? '<span class="pill warn">оплата сегодня</span>' : x.periodFrom < today() ? '<span class="pill warn">срок прошел</span>' : `<span class="pill">с ${dm(x.periodFrom)}</span>`;
    const st = ['Утвержден', 'ПлатежкиСозданы', 'Оплачен'].indexOf(x.status) >= 0 ? 'ok' : x.status === 'Возвращен' ? 'no' : 'warn';
    return `<button class="reg${sel}" data-act="open" data-id="${esc(x.id)}">
      <div class="row"><span class="t">Реестр № ${esc(x.number)}</span>${pendingTab ? deadline : `<span class="pill ${st}">${esc(x.statusName)}</span>`}</div>
      <span class="s">от ${dmy(x.created)} · ${esc(x.author)}${x.org ? ' · ' + esc(x.org) : ''}</span>
      <div class="row"><span class="sum">${money(x.amount)}</span><span class="s">${x.count} ${plural(x.count, 'заявка', 'заявки', 'заявок')}</span></div>
      ${x.comment ? `<span class="c">«${esc(x.comment)}»</span>` : ''}
      ${pendingTab ? '<span class="go">Принять решение</span>' : `<span class="s">${x.decisionDate ? 'Решение ' + dmy(x.decisionDate) + ' в ' + x.decisionDate.slice(11, 16) + ': ' : ''}утверждено ${x.approved}, отклонено ${x.rejected}</span>`}
    </button>`;
  }

  function renderList() {
    const el = $('#paneList');
    if (S.screen === 'settings') { el.innerHTML = settingsHtml(); return; }
    const p = S.lists.pending, rc = S.lists.recent;
    const items = S.tab === 'pending' ? p && p.items : rc && rc.items;
    let body;
    if (!items) body = `<div class="empty">${S.err ? '<b>Нет данных</b>' + esc(S.err) + '<br><br><button class="btn" data-act="reload">Повторить</button>' : 'Загрузка…'}</div>`;
    else if (!items.length) body = S.tab === 'pending' ? '<div class="empty"><b>Реестров на согласовании нет</b>Новый реестр появится здесь автоматически и придет уведомлением. Чтобы проверить сразу, потяните список вниз.<br><br><button class="btn" data-act="refresh">Обновить сейчас</button></div>' : '<div class="empty"><b>Реестров за период нет</b>Выберите период длиннее.</div>';
    else body = items.map((x) => regCard(x, S.tab === 'pending')).join('') + (S.tab === 'pending' ? '<div class="hint">Новые реестры появляются автоматически и приходят уведомлением. Согласованные в ERP исчезают из списка сами.</div>' : '');
    el.innerHTML = `${S.mode === 'demo' ? '<div class="demo-flag">Демо-режим: данные условные, в 1С ничего не записывается</div>' : ''}
      <div class="top"><div class="brand">КРАСНЫЙ МАЯК · СОГЛАСОВАНИЕ</div><h1>Реестры платежей</h1><div class="status">${statusChips()}</div></div>
      <div class="tabs"><button class="tab ${S.tab === 'pending' ? 'on' : ''}" data-act="tab" data-tab="pending">На согласовании${p && p.items.length ? ` <span class="badge">${p.items.length}</span>` : ''}</button>
        <button class="tab ${S.tab === 'recent' ? 'on' : ''}" data-act="tab" data-tab="recent">Решения</button></div>
      <div class="scroll"><div class="ptr${S.refreshing ? ' on' : ''}"><span class="ptr-i">${S.refreshing ? 'Обновление из 1С…' : 'Потяните, чтобы обновить'}</span></div>${S.tab === 'recent' ? periodHtml() : ''}<div class="list">${body}</div></div>
      ${navHtml('list')}`;
    const onDate = () => { const f = ($('#pFrom') || {}).value, t = ($('#pTo') || {}).value; if (f && t) setPeriod({ kind: 'custom', from: f, to: t }); };
    const pf = $('#pFrom'), pt = $('#pTo'); if (pf) pf.addEventListener('change', onDate); if (pt) pt.addEventListener('change', onDate);
  }
  function navHtml(on) {
    return `<nav class="bottom-nav"><button class="${on === 'list' ? 'on' : ''}" data-act="nav" data-to="list">${I.list}Реестры</button><button class="${on === 'settings' ? 'on' : ''}" data-act="nav" data-to="settings">${I.gear}Настройки</button></nav>`;
  }

  function renderDetail(keepScroll) {
    const el = $('#paneDetail');
    const sc = keepScroll && $('.scroll', el) ? $('.scroll', el).scrollTop : 0;
    if (!S.regId) { el.innerHTML = `<div class="dhead tablet-only"><div class="tt"><b>Реестр</b><span>Выберите реестр в списке</span></div><button class="hbtn" data-act="nav" data-to="settings" title="Настройки">${I.gear}</button></div><div class="placeholder">Выберите реестр слева, чтобы принять решение</div>`; return; }
    const R = S.reg;
    if (!R) { el.innerHTML = `<div class="dhead"><button class="back" data-act="close">${I.back}</button><div class="tt"><b>Реестр</b><span>Загрузка…</span></div></div><div class="placeholder">Загрузка реестра…</div>`; return; }
    if (R.error) { el.innerHTML = `<div class="dhead"><button class="back" data-act="close">${I.back}</button><div class="tt"><b>Реестр</b></div></div><div class="placeholder"><div>${esc(R.error)}<br><br><button class="btn" data-act="open" data-id="${esc(S.regId)}">Повторить</button></div></div>`; return; }
    const cur = R.currency || '₽';
    const t = totals();
    const groups = [];
    R.rows.forEach((x) => { let g = groups.find((y) => y.date === x.date); if (!g) { g = { date: x.date, rows: [] }; groups.push(g); } g.rows.push(x); });
    const rowsHtml = groups.map((g) => {
      const d = pd(g.date);
      return `<div class="dgroup">${WD[d.getDay()]}, ${d.getDate()} ${MONG[d.getMonth()]} · ${g.rows.length} ${plural(g.rows.length, 'заявка', 'заявки', 'заявок')}</div>` + g.rows.map((x) => itemHtml(x, cur)).join('');
    }).join('');
    const accs = R.accounts.map((a) => `<div class="a"><div class="an">${esc(a.title)}</div><div class="av">${a.balance != null ? `<span><i>остаток</i>${short(a.balance, cur)}</span>` : ''}<span><i>к оплате</i>${short(a.total, cur)}</span><span class="${a.after < 0 ? 'neg' : ''}"><i>после</i>${short(a.after, cur)}</span></div></div>`).join('');
    const d = draft();
    let foot;
    if (R.canApprove) {
      const left = t.all - t.n;
      foot = `<div class="foot"><div class="info">${left ? `Решение по ${t.n} из ${t.all} — отметьте остальные` : 'Решения по всем строкам приняты'}</div>
        <div class="row">${left ? `<button class="btn grow" data-act="approve-rest">Утвердить остальные (${left})</button>` : ''}
        <button class="btn g grow" data-act="send" ${left ? 'disabled' : ''}>Отправить решение</button></div></div>`;
    } else {
      foot = `<div class="foot"><div class="info">${esc(R.statusName)}${R.decisionDate ? ' · решение ' + esc(R.decisionDate) : ''}${R.decisionComment ? ' · «' + esc(R.decisionComment) + '»' : ''}</div></div>`;
    }
    el.innerHTML = `<div class="dhead"><button class="back" data-act="close" aria-label="Назад">${I.back}</button>
      <div class="tt"><b>Реестр № ${esc(R.title.replace(/^Реестр платежей № /, '').replace(/ от .*/, ''))}</b><span>от ${esc(R.created)} · ${esc(R.author)} · оплата ${dm(R.periodFrom)}${R.periodTo !== R.periodFrom ? '–' + dm(R.periodTo) : ''}</span></div>
      <button class="hbtn" data-act="reload-reg" aria-label="Обновить">${I.refresh}</button></div>
      <div class="scroll"><div class="dbody">
        ${R.comment ? `<div class="card"><div class="cap">Комментарий казначея</div><div style="margin-top:4px">${esc(R.comment)}</div></div>` : ''}
        <div class="kpis"><div class="kpi"><div class="l">К оплате</div><div class="v">${short(R.rows.reduce((s, x) => s + x.amount, 0), cur)}</div></div>
          <div class="kpi"><div class="l">Решения</div><div class="v">${t.n} из ${t.all}</div></div>
          <div class="kpi"><div class="l">Утверждено${t.part ? ' (частично ' + t.part + ')' : ''}</div><div class="v g">${t.ok + t.part} · ${short(t.sumOk, cur)}</div></div>
          <div class="kpi"><div class="l">Отклонено</div><div class="v r">${t.no} · ${short(t.sumNo, cur)}</div></div></div>
        <div class="card accs"><div class="cap">Счета списания · ${R.accounts.length}</div>${accs}</div>
        ${rowsHtml}
        ${R.canApprove ? `<div class="card"><div class="cap">Комментарий к решению</div><div class="ta" style="margin-top:6px"><textarea id="regComment" placeholder="Необязательно — можно надиктовать">${esc(d.comment || '')}</textarea><button class="mic" data-act="mic" data-target="regComment" aria-label="Голосовой ввод">${I.mic}</button></div></div>` : ''}
      </div></div>${foot}`;
    if (keepScroll) $('.scroll', el).scrollTop = sc;
    const ta = $('#regComment'); if (ta) ta.addEventListener('input', () => { draft().comment = ta.value; saveDrafts(); });
  }

  function itemHtml(x, cur) {
    const d = decided(x);
    const cls = d ? (d.v === 'ok' ? 'ok' : d.v === 'no' ? 'no' : 'part') : '';
    const meta = [x.part || x.number, x.article, x.account].filter(Boolean).map(esc).join(' · ');
    let state = '', acts = '';
    if (d && d.v === 'no') state = `<div class="why">Отклонено: ${esc(d.why)}</div>`;
    if (d && d.v === 'part') state = `<div class="pinfo">Оплатить часть: ${money(d.pay, cur)} сейчас · остаток ${money(Math.round((x.amount - d.pay) * 100) / 100, cur)} на ${dm(d.restDate)} (№${esc(shortNum(x.number))}/2, «Согласована»)</div>`;
    if (!S.reg.canApprove && x.partNote) state = `<div class="pinfo">½ Частичная оплата: ${esc(x.partNote)}</div>`;
    if (S.reg.canApprove) {
      acts = `<div class="acts">
        <button class="btn grow ${d && d.v === 'ok' ? 'sel-ok' : ''}" data-act="ok" data-id="${esc(x.id)}">${d && d.v === 'ok' ? '✓ Утверждено' : 'Утвердить'}</button>
        <button class="btn grow ${d && d.v === 'no' ? 'sel-no' : 'r'}" data-act="no" data-id="${esc(x.id)}">${d && d.v === 'no' ? '✕ Отклонено' : 'Отклонить'}</button>
        <button class="btn ${d && d.v === 'part' ? 'sel-part' : 'a'}" data-act="part" data-id="${esc(x.id)}">${d && d.v === 'part' ? '½ Часть' : 'Оплатить часть'}</button></div>`;
    } else if (d) {
      acts = `<div><span class="pill ${d.v === 'ok' ? 'ok' : 'no'}">${d.v === 'ok' ? 'Утверждено' : 'Отклонено'}</span> <span class="ro">${esc(x.statusName || '')}</span></div>`;
    }
    return `<div class="item ${cls}"><div class="h"><span class="v">${esc(x.vendor)}</span><span class="am">${money(x.amount, cur)}</span></div>
      <div class="p">${esc(x.purpose)}</div><div class="m">${meta}${x.priority ? ` · <b style="color:var(--amber)">${esc(x.priority)}</b>` : ''}</div>${state}${acts}</div>`;
  }

  function settingsHtml() {
    const me = S.me || {};
    const c = S.conn || {};
    const poll = me.poll ? `${me.poll.foreground} с — открыто, ${me.poll.background} с — в фоне, пауза ${me.poll.nightFrom}–${me.poll.nightTo}` : '—';
    return `<div class="top"><div class="brand">КРАСНЫЙ МАЯК · СОГЛАСОВАНИЕ</div><h1>Настройки</h1><div class="status">${statusChips()}</div></div>
      <div class="scroll"><div class="settings">
        <div class="card"><div class="cap">Согласующий</div><div class="kv"><span>Пользователь</span><b>${esc(me.user ? me.user.name : '—')}</b>
          <span>Назначен согласующим</span><b>${me.isApprover ? 'да' : 'нет'}</b></div></div>
        <div class="card"><div class="cap">Подключение</div><div class="kv"><span>Сервис</span><b style="word-break:break-all">${esc(c.url || (S.mode === 'native' ? 'в защищенном хранилище' : '—'))}</b>
          <span>Устройство</span><b style="word-break:break-all">${esc(me.device || c.device || '—')}</b><span>VPN</span><b>${S.mode === 'demo' ? 'демо' : esc(vpnText())}</b>
          <span>Опрос</span><b>${esc(poll)}</b></div>
          <div class="acts" style="margin-top:10px"><button class="btn small" data-act="ping">Проверить связь</button>${S.mode === 'native' ? '<button class="btn small" data-act="battery">Не ограничивать в фоне</button><button class="btn small" data-act="vpn">VPN</button><button class="btn small" data-act="vpn-log">Журнал VPN</button>' : ''}</div></div>
        ${loginHtml()}
        <div class="card"><div class="cap">Устройство</div><p class="ro" style="margin:6px 0 10px">Отключение удаляет ключ с этого устройства. Подключить снова можно по новому QR-коду из настроек платежного календаря.</p>
          <button class="btn r" data-act="forget">Отключить устройство</button></div>
        <div class="card"><div class="cap">О приложении</div><p class="ro" style="margin:6px 0 0">Красный маяк Согласование ${VERSION}. Разработка — «Лаборатория Вектор» (VectrLab). Встроенный VPN-клиент OpenVPN — по лицензии GPL v2; исходный код приложения предоставляется получателям.</p></div>
      </div></div>${navHtml('settings')}`;
  }
  const vpnText = () => ({ connected: 'подключен', connecting: 'подключается', disconnected: 'отключен', noprofile: 'профиль не загружен' }[S.vpn.state] || 'неизвестно');

  /* ---------- нижние листы: отклонение, оплата части, отправка ---------- */
  let sheet = null;
  function openSheet(s) { sheet = s; sheet.err = ''; renderSheet(); }
  function closeSheet() { sheet = null; $('#sheet').innerHTML = ''; }
  function renderSheet() {
    const el = $('#sheet');
    if (!sheet) { el.innerHTML = ''; return; }
    const cur = (S.reg && S.reg.currency) || '₽';
    let h = '', b = '', f = '';
    if (sheet.kind === 'no') {
      const x = S.reg.rows.find((r) => r.id === sheet.id);
      const reasons = ['Перенести на следующую неделю', 'Сначала сверка с поставщиком', 'Нет средств на счете', 'Уточнить сумму', 'Нет закрывающих документов'];
      h = 'Отклонить заявку';
      b = `<div class="ro">${esc(x.vendor)} · ${money(x.amount, cur)}</div>
        <div class="chips">${reasons.map((r) => `<button data-act="reason" data-r="${esc(r)}" class="${sheet.why === r ? 'on' : ''}">${esc(r)}</button>`).join('')}</div>
        <div class="ta"><textarea id="whyText" placeholder="Причина отклонения — обязательно. Можно надиктовать">${esc(sheet.why || '')}</textarea><button class="mic" data-act="mic" data-target="whyText" aria-label="Голосовой ввод">${I.mic}</button></div>
        <div class="note">Заявка останется в статусе «Согласована» и вернется в платежный календарь казначею с этой причиной — ее перенесут на ближайший платежный день.</div>`;
      f = `<button class="btn grow" data-act="sheet-close">Отмена</button><button class="btn grow" style="background:var(--red);border-color:var(--red);color:#fff" data-act="no-save">Отклонить</button>`;
    } else if (sheet.kind === 'part') {
      const x = S.reg.rows.find((r) => r.id === sheet.id);
      const pay = parseMoney(sheet.payText), valid = pay > 0 && pay < x.amount;
      const rest = valid ? Math.round((x.amount - pay) * 100) / 100 : 0;
      const n = shortNum(x.number);
      const p1 = recalcPurpose(x.purpose, x.amount, valid ? pay : x.amount), p2 = recalcPurpose(x.purpose, x.amount, rest);
      const days = payDaysAfter(x.date);
      const opts = days.slice(0, 15).map((v) => `<button data-act="rest" data-d="${v}" class="${sheet.restDate === v ? 'on' : ''}">${DOW[pd(v).getDay()]} ${dm(v)}</button>`).join('');
      h = 'Оплатить часть';
      b = `<div class="ro">${esc(x.number)} · ${esc(x.vendor)} · ${money(x.amount, cur)}</div>
        <div class="part p1"><div class="l"><span>Оплатить сейчас · № ${esc(n)}/1</span><span>К оплате · ${dm(x.date)}</span></div>
          <input class="amount-input pay-edit" id="payInput" inputmode="decimal" autocomplete="off" value="${esc(sheet.payText)}" placeholder="Сумма к оплате" aria-label="Сумма к оплате, ${esc(cur)}">
          <div class="pv" id="pv1" ${valid && p1.changed ? '' : 'hidden'}>Назначение: ${valid && p1.changed ? markPurpose(p1.text) : ''}</div></div>
        <div class="chips"><button data-act="pct" data-p="30">30%</button><button data-act="pct" data-p="50">Пополам</button><button data-act="pct" data-p="70">70%</button></div>
        <div class="part"><div class="l"><span>Остаток позже · № ${esc(n)}/2</span><span>Согласована · в календарь</span></div>
          <div class="big" id="restBig" style="font-size:22px">${valid ? money(rest, cur) : '—'}</div>
          <div class="ro" style="margin:4px 0 6px">Дата оплаты остатка — только платежные дни</div>
          <div class="chips day-chips">${opts || '<span class="ro">Нет платежных дней — обновите реестр</span>'}</div></div>
        <div class="keypad">${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', '⌫'].map((k) => `<button data-act="key" data-k="${k}">${k}</button>`).join('')}</div>
        <div class="note">Как при разделении в 1С: две заявки №${esc(n)}/1 и №${esc(n)}/2, суммы в назначении пересчитаны, в комментарии — исходная сумма ${money(x.amount, cur)} и номера частей, в реестре — пометка «Частичная оплата». Применяется при отправке решения.</div>
        <div class="err" id="partErr" ${sheet.err || (!valid && sheet.payText) ? '' : 'hidden'}>${esc(sheet.err || (!valid && sheet.payText ? 'Сумма к оплате должна быть больше нуля и меньше суммы заявки' : ''))}</div>`;
      f = `${draft().rows[x.id] && draft().rows[x.id].v === 'part' ? '<button class="btn" data-act="part-clear">Убрать</button>' : ''}<button class="btn g grow" id="partSave" data-act="part-save" ${valid && sheet.restDate ? '' : 'disabled'}>${valid ? 'Утвердить ' + money(pay, cur) + ' к оплате' : 'Утвердить часть'}</button>`;
    } else if (sheet.kind === 'send') {
      const t = totals(); const d = draft();
      h = 'Отправить решение?';
      b = `<div class="kv"><span>Утверждено</span><b>${t.ok} — ${money(S.reg.rows.filter((x) => (d.rows[x.id] || {}).v === 'ok').reduce((s, x) => s + x.amount, 0), cur)} → «К оплате»</b>
          ${t.part ? `<span>Оплата части</span><b>${t.part} — ${money(S.reg.rows.filter((x) => (d.rows[x.id] || {}).v === 'part').reduce((s, x) => s + d.rows[x.id].pay, 0), cur)} сейчас, остатки → «Согласована»</b>` : ''}
          <span>Отклонено</span><b>${t.no} — ${money(t.sumNo, cur)} → остаются «Согласована», в календарь</b></div>
        <div class="ta"><textarea id="sendComment" placeholder="Комментарий к решению — необязательно">${esc(d.comment || '')}</textarea><button class="mic" data-act="mic" data-target="sendComment" aria-label="Голосовой ввод">${I.mic}</button></div>
        <div class="note">Задача согласования в 1С будет выполнена. Изменить решение после отправки нельзя.</div>
        ${sheet.err ? `<div class="err">${esc(sheet.err)}</div>` : ''}`;
      f = `<button class="btn grow" data-act="sheet-close" ${S.sending ? 'disabled' : ''}>Отмена</button><button class="btn g grow" data-act="send-go" ${S.sending ? 'disabled' : ''}>${S.sending ? 'Отправка…' : 'Отправить'}</button>`;
    }
    if (sheet.kind === 'log') {
      h = 'Журнал VPN';
      b = `<div class="ro">Состояние VPN: ${esc(sheet.state || '')}. Строки «Routes», «Apps may use VPN» и ошибки показывают, куда идет трафик приложения.</div>
        ${sheet.probe ? `<div class="note">${esc(sheet.probe)}</div>` : ''}
        <pre style="white-space:pre-wrap;font-size:11px;line-height:1.35;background:var(--bg);border-radius:10px;padding:10px;margin:0;max-height:52vh;overflow:auto">${esc(sheet.text || 'Журнал пуст')}</pre>`;
      f = `<button class="btn grow" data-act="probe">Проверить порт сервера</button><button class="btn grow" data-act="log-copy">Скопировать</button>`;
    }
    el.innerHTML = `<div class="shade" data-act="shade"><div class="sheet" role="dialog" aria-label="${esc(h)}"><div class="sh"><b>${esc(h)}</b><button class="x" data-act="sheet-close" aria-label="Закрыть">✕</button></div><div class="sb">${b}</div><div class="sf">${f}</div></div></div>`;
    const why = $('#whyText'); if (why) why.addEventListener('input', () => { sheet.why = why.value; });
    const sc = $('#sendComment'); if (sc) sc.addEventListener('input', () => { draft().comment = sc.value; saveDrafts(); });
    const pi = $('#payInput'); if (pi) pi.addEventListener('input', () => { sheet.payText = pi.value; sheet.fresh = false; sheet.err = ''; partLive(); });
    const onDay = el.querySelector('.day-chips .on'); if (onDay && onDay.scrollIntoView) onDay.scrollIntoView({ inline: 'center', block: 'nearest' });
  }

  /* Живое обновление окна «Оплатить часть» при вводе с клавиатуры телефона — без перерисовки,
     чтобы поле не теряло фокус и нажатие «Утвердить» не пропадало. */
  function partLive() {
    if (!sheet || sheet.kind !== 'part') return;
    const x = S.reg.rows.find((r) => r.id === sheet.id), cur = (S.reg && S.reg.currency) || '₽';
    const pay = parseMoney(sheet.payText), valid = pay > 0 && pay < x.amount;
    const rest = valid ? Math.round((x.amount - pay) * 100) / 100 : 0;
    const set = (id, fn) => { const e = $('#' + id); if (e) fn(e); };
    set('restBig', (e) => { e.textContent = valid ? money(rest, cur) : '—'; });
    set('partErr', (e) => { const t = !valid && sheet.payText ? 'Сумма к оплате должна быть больше нуля и меньше суммы заявки' : ''; e.textContent = t; e.hidden = !t; });
    set('partSave', (e) => { e.disabled = !(valid && sheet.restDate); e.textContent = valid ? 'Утвердить ' + money(pay, cur) + ' к оплате' : 'Утвердить часть'; });
    set('pv1', (e) => { const p1 = recalcPurpose(x.purpose, x.amount, valid ? pay : x.amount); e.hidden = !(valid && p1.changed); e.innerHTML = valid && p1.changed ? 'Назначение: ' + markPurpose(p1.text) : ''; });
  }

  /* ---------- голосовой ввод ---------- */
  async function listen(targetId) {
    const ta = document.getElementById(targetId);
    const put = (text) => {
      if (!text) return;
      const cur = ta.value.trim();
      ta.value = (cur ? cur + ' ' : '') + text.charAt(0).toUpperCase() + text.slice(1);
      ta.dispatchEvent(new Event('input'));
    };
    if (S.mode === 'native') {
      showListening('Слушаю…', true);
      const r = await N('listen', { lang: 'ru-RU' });
      hideListening();
      if (r.text) put(r.text);
      else if (r.error && r.error !== 'cancel') { toast(r.error, 4500); ta.focus(); }
      return;
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) { toast('Голосовой ввод работает в приложении на Android; в этом браузере он недоступен'); return; }
    const rec = new SR(); rec.lang = 'ru-RU'; rec.interimResults = false; rec.maxAlternatives = 1;
    showListening('Слушаю · онлайн (браузер)', false, () => rec.abort());
    rec.onresult = (e) => { put(e.results[0][0].transcript); };
    rec.onerror = (e) => { if (e.error !== 'aborted') toast('Не удалось распознать речь: ' + e.error); };
    rec.onend = () => hideListening();
    rec.start();
  }
  function showListening(text, nativeCancel, onCancel) {
    const el = $('#listen');
    el.innerHTML = `<div class="listen"><div class="box"><div class="pulse">${I.mic}</div><b id="listenText">${esc(text)}</b><span class="ro">Говорите — текст добавится в поле</span><button class="btn" id="listenCancel">Отмена</button></div></div>`;
    $('#listenCancel').onclick = () => { if (nativeCancel) N('listenCancel').catch(() => {}); if (onCancel) onCancel(); hideListening(); };
  }
  function hideListening() { $('#listen').innerHTML = ''; }

  /* ---------- подключение ---------- */
  function renderSetup() {
    const el = $('#paneList');
    $('#app').classList.remove('show-detail');
    $('#paneDetail').innerHTML = '';
    const step = S.setupStep;
    const prof = S.profile;
    let body;
    if (step === 1) {
      body = `<div class="steps"><i class="on"></i><i></i></div><div class="brand">ШАГ 1 ИЗ 2</div><h2>Подключение к сети предприятия</h2>
        <p>Загрузите профиль VPN — файл .ovpn с сертификатом, который выдал администратор. Отдельное приложение OpenVPN не нужно: VPN встроен.</p>
        ${prof ? `<div class="card"><div class="cap">Профиль загружен</div><div class="kv" style="margin-top:6px"><span>Файл</span><b>${esc(prof.name)}</b><span>Сервер</span><b>${esc(prof.server)}</b>
          <span>Сертификат</span><b>${esc(prof.certUntil ? 'до ' + prof.certUntil : 'в профиле')}</b><span>Через VPN</span><b>${esc((prof.routes || []).join(', ') || 'сети из профиля')}</b></div></div>
          ${prof.needsKeyPassword ? '<div class="field"><label>Пароль ключа</label><input id="keyPass" type="password" autocomplete="off"></div>' : ''}` : ''}
        <button class="btn ${prof ? '' : 'g'}" data-act="pick-ovpn">${prof ? 'Выбрать другой файл' : 'Выбрать файл .ovpn'}</button>
        ${prof ? '<button class="btn g" data-act="vpn-connect">Подключить VPN и продолжить</button>' : ''}
        <div class="note">Через VPN идет только трафик этого приложения к сети предприятия. При первом подключении Android один раз спросит разрешение на VPN.</div>
        ${S.err ? `<div class="err">${esc(S.err)}</div>` : ''}
        ${native ? '' : '<button class="btn" data-act="demo">Открыть демо-режим (без сервера)</button>'}`;
    } else {
      body = `<div class="steps"><i class="on"></i><i class="on"></i></div><div class="brand">ШАГ 2 ИЗ 2</div><h2>Привязка к пользователю 1С</h2>
        <p>В 1С откройте «НСИ и администрирование → Администрирование → Настройки платежного календаря VectrLab» и нажмите «Подключить устройство по QR-коду».</p>
        <button class="btn g" data-act="scan">Сканировать QR-код</button>
        <div class="field"><label class="ro">или вставьте ссылку из QR-кода</label><input id="linkInput" placeholder="vlpay://connect?..." autocomplete="off"></div>
        <button class="btn" data-act="link">Подключить по ссылке</button>
        ${S.err ? `<div class="err">${esc(S.err)}</div>` : ''}
        ${loginHtml()}
        ${native ? '<button class="btn" data-act="vpn-log">Журнал VPN и проверка связи</button><button class="btn" data-act="setup-back">Назад к VPN</button>' : '<button class="btn" data-act="demo">Открыть демо-режим (без сервера)</button>'}`;
    }
    el.innerHTML = `<div class="scroll"><div class="setup"><div class="brand">КРАСНЫЙ МАЯК · СОГЛАСОВАНИЕ</div>${body}</div></div>`;
  }

  async function connectWith(link) {
    const c = parseConnect(link);
    if (c) S.lastUrl = c.url;
    if (!c) { S.err = 'Это не QR-код подключения VectrLab. Ссылка должна начинаться с vlpay://connect'; renderSetup(); return; }
    S.err = '';
    if (S.mode === 'native') {
      const r = await N('saveConnection', c);
      if (r.error) { S.err = r.error; renderSetup(); return; }
    } else {
      S.mode = 'http'; S.conn = c;
    }
    try {
      if (S.mode === 'native' && !(await waitVpn(25000))) throw new Error('VPN не подключился');
      const info = await N('appInfo').catch(() => ({ model: navigator.userAgent.slice(0, 40), os: 'Браузер', version: VERSION }));
      const r = await api('POST', '/v1/devices/activate', { model: info.model, os: info.os, app: info.version || VERSION });
      if (r.status !== 200) {
        S.err = loginRejected(r) ? loginHint() + ' (' + ((r.body && r.body.message) || '401') + ')' : (r.body && r.body.message) || 'Сервис вернул ошибку ' + r.status;
        if (S.mode === 'native') await N('forget'); else { S.mode = 'none'; S.conn = null; }
        renderSetup(); return;
      }
      S.me = r.body; S.connected = true;
      Store.set('activated', c.device);   // подключенным считается только активированное устройство
      if (S.mode === 'http') Store.set('conn', S.conn);
      toast('Устройство подключено: ' + r.body.user.name);
      startMain();
      // Проверка раз в минуту в фоне требует снять ограничения батареи — Android спросит один раз
      if (S.mode === 'native') N('requestIgnoreBattery').catch(() => {});
    } catch (e) {
      S.err = 'Сервис недоступен: ' + e.message + '. Проверьте VPN и адрес в QR-коде.';
      if (S.mode !== 'native') { S.mode = 'none'; S.conn = null; }
      renderSetup();
    }
  }

  function startDemo() {
    mock = window.VLMock.createMock();
    S.mode = 'demo';
    S.conn = parseConnect(mock.issueDevice('https://erp.demo/hs/vlpay'));
    api('POST', '/v1/devices/activate', { model: 'Демо', os: 'Браузер', app: VERSION }).then((r) => { S.me = r.body; S.connected = true; startMain(); });
    setTimeout(() => { if (S.mode === 'demo') { mock.addRegister(); loadList('pending', true); } }, 25000);
  }

  async function forgetConnection(ask) {
    if (ask && !window.confirm('Отключить устройство? Ключ будет удален с этого устройства.')) return;
    if (S.mode === 'native') await N('forget').catch(() => {});
    Store.del('conn'); Store.del('activated');
    stopPolling();
    Object.assign(S, { connected: false, conn: null, me: null, lists: { pending: null, recent: null }, etag: {}, regId: null, reg: null, screen: 'list', setupStep: native ? 2 : 1, knownPending: null, mode: native ? 'native' : 'none' });
    renderSetup();
  }

  /* ---------- главный цикл ---------- */
  let timer = null;
  function startPolling() {
    stopPolling();
    const sec = (S.me && S.me.poll && S.me.poll.foreground) || 20;
    if (S.mode === 'native') return;   // в приложении проверку ведет служба Android, интерфейс обновляется по событиям
    timer = setInterval(() => {
      if (document.hidden) return;
      loadList(S.tab === 'recent' ? 'recent' : 'pending', true);
      if (S.tab === 'recent') loadList('pending', true);
      if (S.regId && S.reg && !S.reg.error && !sheet) refreshRegisterSilently();
    }, sec * 1000);
  }
  function stopPolling() { if (timer) clearInterval(timer); timer = null; }
  async function refreshRegisterSilently() {
    try {
      const r = await api('GET', '/v1/registers/' + encodeURIComponent(S.regId), null, S.regEtag);
      if (r.status === 200) {
        const wasApprove = S.reg.canApprove;
        S.reg = r.body; S.regEtag = r.etag;
        if (wasApprove && !S.reg.canApprove) toast('Реестр согласован в ERP: ' + S.reg.statusName);
        renderDetail(true);
      }
    } catch (e) { /* фоновое обновление — без сообщений */ }
  }

  function startMain() {
    S.screen = 'list'; S.err = '';
    renderList(); renderDetail();
    loadList('pending'); loadList('recent', true);
    startPolling();
    if (S.mode === 'native') N('setPoll', (S.me && S.me.poll) || {}).catch(() => {});
  }

  function onEvent(name, d) {
    if (name === 'vpn') {
      const was = S.vpn.state; S.vpn = d;
      if (!S.connected) { if (d.state === 'error') { S.err = d.message || 'VPN не подключился'; renderSetup(); } return; }
      renderList();
      if (d.state === 'connected' && was !== 'connected') {
        if (!S.me || !S.me.user) api('GET', '/v1/me').then((r) => { if (r.status === 200) { S.me = r.body; startPolling(); renderList(); } }).catch(() => {});
        loadList('pending', true); if (S.regId) refreshRegisterSilently();
      }
    }
    if (name === 'registersChanged') { S.etag = {}; loadList('pending', true); loadList('recent', true); if (S.regId && S.reg && !S.reg.error && !sheet) refreshRegisterSilently(); }
    if (name === 'openRegister' && d.id) openRegister(d.id);
    if (name === 'resume' && S.me) { loadList('pending', true); if (S.regId) refreshRegisterSilently(); }
    if (name === 'profile') { if (d.error) S.err = d.error; else { S.profile = d; S.err = ''; } if (!S.me) { S.setupStep = 1; renderSetup(); } }
  }

  /* ---------- действия ---------- */
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act]');
    if (!t) return;
    const a = t.dataset.act;
    if (a === 'shade' && e.target !== t) return;
    switch (a) {
      case 'open': openRegister(t.dataset.id); break;
      case 'close': closeRegister(); break;
      case 'tab': S.tab = t.dataset.tab; renderList(); if (!S.lists[S.tab]) loadList(S.tab); break;
      case 'nav': S.screen = t.dataset.to; if (S.screen === 'settings') { $('#app').classList.remove('show-detail'); } renderList(); break;
      case 'reload': S.err = ''; S.etag = {}; loadList(S.tab); break;
      case 'refresh': forceRefresh(); break;
      case 'reload-reg': openRegister(S.regId, true); break;
      case 'ok': { const cur = draft().rows[t.dataset.id]; setDecision(t.dataset.id, cur && cur.v === 'ok' ? null : { v: 'ok' }); break; }
      case 'no': { const cur = draft().rows[t.dataset.id]; openSheet({ kind: 'no', id: t.dataset.id, why: cur && cur.v === 'no' ? cur.why : '' }); break; }
      case 'part': {
        const x = S.reg.rows.find((r) => r.id === t.dataset.id); const cur = draft().rows[x.id];
        const days = payDaysAfter(x.date), week = addDays(x.date < today() ? today() : x.date, 7);
        const def = days.find((v) => v >= week) || days[0] || '';
        const keep = cur && cur.v === 'part' && days.indexOf(cur.restDate) >= 0 ? cur.restDate : def;
        openSheet({ kind: 'part', id: x.id, payText: moneyText(cur && cur.v === 'part' ? cur.pay : Math.round(x.amount / 2)), fresh: true, restDate: keep });
        break;
      }
      case 'approve-rest': S.reg.rows.forEach((x) => { if (!draft().rows[x.id]) draft().rows[x.id] = { v: 'ok' }; }); saveDrafts(); renderDetail(true); break;
      case 'send': openSheet({ kind: 'send' }); break;
      case 'send-go': sendDecision(); break;
      case 'sheet-close': if (!S.sending) closeSheet(); break;
      case 'shade': if (!S.sending) closeSheet(); break;
      case 'reason': sheet.why = t.dataset.r; renderSheet(); break;
      case 'no-save': {
        const why = String(sheet.why || '').trim();
        if (!why) { toast('Укажите причину отклонения'); return; }
        const id = sheet.id; closeSheet(); setDecision(id, { v: 'no', why }); break;
      }
      case 'pct': { const x = S.reg.rows.find((r) => r.id === sheet.id); sheet.payText = moneyText(Math.round(x.amount * Number(t.dataset.p)) / 100); sheet.fresh = true; sheet.err = ''; renderSheet(); break; }
      case 'key': {
        // Кнопки приложения: после «Пополам/30%/70%» и при открытии ввод начинается заново
        const k = t.dataset.k, wasFresh = sheet.fresh;
        let txt = wasFresh ? '' : String(sheet.payText || '');
        sheet.fresh = false;
        if (k === '⌫') txt = wasFresh ? '' : txt.slice(0, -1);
        else if (k === ',') { if (txt.indexOf(',') < 0) txt = (txt || '0') + ','; }
        else { const dec = txt.split(',')[1]; if (dec === undefined || dec.length < 2) txt = (txt === '0' ? '' : txt) + k; }
        sheet.payText = txt; sheet.err = ''; renderSheet(); break;
      }
      case 'rest': sheet.restDate = t.dataset.d; renderSheet(); break;
      case 'part-save': {
        const x = S.reg.rows.find((r) => r.id === sheet.id), pay = parseMoney(sheet.payText);
        if (!(pay > 0 && pay < x.amount)) { sheet.err = 'Сумма к оплате должна быть больше нуля и меньше суммы заявки'; renderSheet(); break; }
        if (!sheet.restDate) { sheet.err = 'Выберите платежный день для остатка'; renderSheet(); break; }
        const id = sheet.id; const v = { v: 'part', pay, restDate: sheet.restDate }; closeSheet(); setDecision(id, v); break;
      }
      case 'part-clear': { const id = sheet.id; closeSheet(); setDecision(id, null); break; }
      case 'mic': listen(t.dataset.target); break;
      case 'ping': {
        try { const r = await api('GET', '/v1/ping'); toast(r.status === 200 ? `Связь есть: API ${r.body.api}, время сервера ${r.body.time.slice(11, 16)}` : loginRejected(r) ? loginHint() : 'Сервис вернул ' + r.status + (r.body && r.body.message ? ': ' + r.body.message : ''), 6000); S.erp = r.status === 200 ? 'ok' : 'bad'; }
        catch (err) { S.erp = 'bad'; toast('Нет связи: ' + err.message); }
        renderList(); break;
      }
      case 'forget': forgetConnection(true); break;
      case 'period': {
        const k = t.dataset.k;
        if (k === 'custom') { const r = periodRange(); setPeriod({ kind: 'custom', from: r.from, to: r.to }); }
        else setPeriod({ kind: k });
        break;
      }
      case 'login-save': case 'login-clear': {
        const clear = a === 'login-clear';
        const login = clear ? '' : String(($('#login1c') || {}).value || '').trim();
        let pass = clear ? '' : String(($('#pass1c') || {}).value || '');
        if (!clear && login && !pass && login === S.login1c) { toast('Введите пароль, чтобы заменить сохраненный'); break; }
        const r = await N('setLogin', { login, password: pass }).catch((err) => ({ error: err.message }));
        if (r.error) { toast(r.error, 5000); break; }
        S.login1c = r.login || ''; pass = '';
        toast(S.login1c ? 'Вход в 1С сохранен: ' + S.login1c : 'Вход в 1С очищен');
        if (S.connected) renderList(); else { S.err = ''; renderSetup(); }
        break;
      }
      case 'battery': N('requestIgnoreBattery').then((r) => toast(r.ignored ? 'Приложение не ограничивается в фоне' : 'Разрешите работу в фоне в настройках Android')).catch(() => {}); break;
      case 'vpn': N('vpnConnect', {}).then((r) => { if (r.state) S.vpn = r; renderList(); }).catch(() => {}); break;
      case 'pick-ovpn': {
        S.err = '';
        const r = await N('pickOvpn').catch(() => ({ error: 'Выбор файла доступен в приложении на Android' }));
        if (r.error) { if (r.error !== 'cancel') S.err = r.error; } else S.profile = r;
        renderSetup(); break;
      }
      case 'vpn-connect': {
        const kp = $('#keyPass');
        S.err = ''; t.disabled = true; t.textContent = 'Подключение…';
        const r = await N('vpnConnect', { keyPassword: kp ? kp.value : '' }).catch((err) => ({ error: err.message }));
        if (r.error) { S.err = r.error; renderSetup(); } else { S.vpn = r; S.setupStep = 2; renderSetup(); }
        break;
      }
      case 'setup-back': S.setupStep = 1; S.err = ''; renderSetup(); break;
      case 'vpn-log': {
        const r = await N('vpnLog').catch(() => ({ text: 'Журнал доступен в приложении на Android' }));
        openSheet({ kind: 'log', text: r.text, state: { connected: 'подключен', connecting: 'подключается', disconnected: 'отключен', noprofile: 'профиль не загружен', error: 'ошибка' }[r.state] || r.state || '' });
        break;
      }
      case 'probe': {
        sheet.probe = 'Проверка…'; renderSheet();
        const r = await N('probe', { url: S.lastUrl || '' }).catch((e) => ({ ok: false, error: e.message }));
        sheet.probe = r.ok ? `Порт ${r.target} открыт: соединение за ${r.ms} мс. Сеть в порядке — смотрите публикацию и адрес.`
          : `Порт ${r.target || ''} недоступен: ${r.error}. ${/refused|ECONNREFUSED/i.test(r.error || '') ? 'Отказ в соединении — адрес достижим, но порт закрыт (веб-сервер или брандмауэр).' : /timed? ?out|ETIMEDOUT|EHOSTUNREACH|ENETUNREACH/i.test(r.error || '') ? 'Нет ответа — до адреса нет маршрута через VPN или пакеты блокируются (маршруты профиля, client-to-client, брандмауэр).' : ''}`;
        const lg = await N('vpnLog').catch(() => null); if (lg) sheet.text = lg.text;
        renderSheet(); break;
      }
      case 'log-copy': N('copy', { text: (sheet.probe ? sheet.probe + '\n\n' : '') + (sheet.text || '') }).then(() => toast('Журнал скопирован — вставьте его в сообщение')).catch(() => {}); break;
      case 'scan': {
        if (!native) { toast('Камера доступна в приложении на Android. В браузере вставьте ссылку из QR-кода.'); break; }
        const r = await N('scanQr');
        if (r.text) connectWith(r.text); else if (r.error && r.error !== 'cancel') { S.err = r.error; renderSetup(); }
        break;
      }
      case 'link': connectWith(($('#linkInput') || {}).value || ''); break;
      case 'demo': startDemo(); break;
      default: break;
    }
  });

  /* ---------- принудительное обновление: «потянуть вниз» ---------- */
  async function forceRefresh() {
    if (S.refreshing || !S.connected) return;
    S.refreshing = true; S.err = ''; renderList();
    try {
      if (S.mode === 'native') {
        if (S.vpn.state !== 'connected' && S.vpn.state !== 'noprofile') N('vpnConnect', {}).catch(() => {});
        await waitVpn(25000);
      }
      S.etag = {};
      await Promise.all([loadList('pending', false), loadList('recent', true)]);
      if (S.regId && S.reg && !S.reg.error && !sheet) await refreshRegisterSilently();
      if (S.mode === 'native') N('syncNow').catch(() => {});
      toast(S.erp === 'ok' ? 'Обновлено из 1С в ' + hm(new Date()) : 'Не удалось обновить: ' + (S.err || 'нет связи с ERP'));
    } finally { S.refreshing = false; renderList(); }
  }
  (function pullToRefresh() {
    const pane = $('#paneList');
    const GO = 64, MAX = 96;
    let st = null;
    const box = () => $('.ptr', pane);
    pane.addEventListener('touchstart', (e) => {
      const sc = e.target.closest('.scroll');
      if (!sc || !pane.contains(sc) || S.screen !== 'list' || !S.connected || S.refreshing || sc.scrollTop > 0 || e.touches.length !== 1) { st = null; return; }
      st = { y0: e.touches[0].clientY, x0: e.touches[0].clientX, dy: 0, active: false };
    }, { passive: true });
    pane.addEventListener('touchmove', (e) => {
      if (!st) return;
      const dy = e.touches[0].clientY - st.y0, dx = Math.abs(e.touches[0].clientX - st.x0);
      if (!st.active) { if (dy > 8 && dy > dx) st.active = true; else if (dy < 0 || dx > 12) { st = null; return; } else return; }
      if (e.cancelable) e.preventDefault();
      st.dy = Math.min(MAX, dy * 0.5);
      const b = box(); if (!b) return;
      b.style.transition = 'none'; b.style.height = st.dy + 'px'; b.classList.toggle('ready', st.dy >= GO);
      b.firstChild.textContent = st.dy >= GO ? 'Отпустите, чтобы обновить из 1С' : 'Потяните, чтобы обновить';
    }, { passive: false });
    const end = () => {
      if (!st) return;
      const go = st.active && st.dy >= GO; st = null;
      const b = box(); if (b) { b.style.transition = ''; b.style.height = ''; b.classList.remove('ready'); }
      if (go) forceRefresh();
    };
    pane.addEventListener('touchend', end); pane.addEventListener('touchcancel', end);
  })();

  let toastTimer = null;
  function toast(text, ms) {
    const el = $('#toast'); el.textContent = text; el.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('hidden'), ms || 3200);
  }

  /* ---------- запуск ---------- */
  async function boot() {
    if (native) {
      const st = await N('getConnection').catch(() => ({}));
      const v = await N('vpnState').catch(() => ({ state: 'unknown' }));
      S.vpn = v; S.login1c = st.login || '';
      if (st.connected && Store.get('activated', '') !== st.device) {
        await N('forget').catch(() => {});      // ключ от незавершенной активации — подключать заново по QR
        st.connected = false;
      }
      if (st.connected) {
        S.connected = true;
        await waitVpn(20000);                     // первый запрос — после подключения VPN
        try {
          const r = await api('GET', '/v1/me');
          if (r.status === 200) { S.me = r.body; startMain(); return; }
          if (loginRejected(r)) { S.erp = 'bad'; startMain(); S.screen = 'settings'; renderList(); toast(loginHint(), 7000); return; }
          if (r.status === 401) { await N('forget'); Store.del('activated'); S.connected = false; S.err = (r.body && r.body.message) || ''; }
          else { S.erp = 'bad'; S.err = (r.body && r.body.message) || ('Ошибка сервиса ' + r.status); startMain(); return; }
        } catch (e) { S.erp = 'bad'; startMain(); return; }   // нет связи — данные придут по событию vpn
      }
      S.setupStep = v.state === 'noprofile' || !v.state ? 1 : 2;
      renderSetup();
      return;
    }
    const params = new URLSearchParams(location.search);
    if (params.get('demo') === '1') { startDemo(); return; }
    const saved = Store.get('conn', null);
    if (saved && saved.url) {
      S.mode = 'http'; S.conn = saved;
      try { const r = await api('GET', '/v1/me'); if (r.status === 200) { S.me = r.body; S.connected = true; startMain(); return; } } catch (e) { /* стенд недоступен */ }
      S.mode = 'none'; S.conn = null;
    }
    const link = params.get('connect');
    S.setupStep = link ? 2 : 1;
    renderSetup();
    if (link) connectWith(link);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && S.me) onEvent('resume', {}); });

  window.VLApp = { S, recalcPurpose, parseConnect, startDemo, totals: () => totals() };
  boot();
})();
