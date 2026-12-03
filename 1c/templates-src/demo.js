/* Демо-режим для просмотра шаблона в обычном браузере, без 1С.
   Имитирует ответы формы обработки на команды страницы. */
(function () {
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function parse(d) { var p = d.split('-'); return new Date(+p[0], +p[1] - 1, +p[2], 12); }
  function iso(v) { return v.getFullYear() + '-' + pad2(v.getMonth() + 1) + '-' + pad2(v.getDate()); }
  function add(d, n) { var v = parse(d); v.setDate(v.getDate() + n); return iso(v); }
  function work(d) { var w = parse(d).getDay(); return w !== 0 && w !== 6; }
  function next(d, dir) { while (!work(d)) d = add(d, dir); return d; }
  function shift(d, n) { var s = n < 0 ? -1 : 1; d = next(d, s); for (var i = 0; i < Math.abs(n); i++) d = next(add(d, s), s); return d; }

  var today = '2026-11-09';
  var st = { start: today, days: 5, draft: {}, history: [], registers: [], inRegister: {} };
  var accounts = [
    { id: 'sber', name: 'Сбербанк', tail: '40702 ···· 4821', number: '40702810638000004821', org: 'АПК «Зеленые поля»', orgId: 'o1', icon: 'С', opening: 4200000, reserve: 500000, facts: {} },
    { id: 'rshb', name: 'Россельхозбанк', tail: '40702 ···· 0936', number: '40702810300000000936', org: 'АПК «Зеленые поля»', orgId: 'o1', icon: 'Р', opening: 2850000, reserve: 400000, facts: {} },
    { id: 'vtb', name: 'ВТБ', tail: '40702 ···· 7510', number: '40702810400000007510', org: 'ООО «АгроСервис»', orgId: 'o2', icon: 'В', opening: 1450000, reserve: 100000, facts: {} },
    { id: 'sber2', name: 'Сбербанк', tail: '40702 ···· 1177', number: '40702810938000011177', org: 'ООО «АгроСервис»', orgId: 'o2', icon: 'С', opening: 650000, reserve: 0, facts: {} }
  ];
  var articles = { a1: 'Оплата поставщикам ТМЦ', a2: 'ГСМ', a3: 'Оплата труда', a4: 'Лизинговые платежи', a5: 'Налоги и сборы', a6: 'Транспортные услуги', a7: 'Поступления от покупателей', a8: 'Прочие поступления' };
  var incomes = [
    ['ПБ-000311', 'ООО «ЗерноТрейд»', 'Оплата за зерно по договору 14/26', 1250000, '2026-11-10', 'sber', [['a7', 1250000]], true],
    ['ПБ-000312', 'АО «МелькомбинатЮг»', 'Реализация продукции', 2400000, '2026-11-12', 'rshb', [['a7', 2400000]], false],
    ['ПБ-000313', 'КФХ Иванов А.П.', 'Услуги техники · уборка', 700000, '2026-11-13', 'vtb', [['a8', 700000]], false]
  ].map(function (r, i) {
    return { id: 'in-' + (311 + i), number: r[0], vendor: r[1], purpose: r[2], amount: r[3], date: r[4], account: r[5], parts: r[6].map(function (x) { return { article: x[0], amount: x[1] }; }), posted: r[7], statusName: r[7] ? 'Проведен' : 'Не проведен' };
  });
  var planned = [
    ['ОП-000021', 'АО «МелькомбинатЮг»', 'Оплата по договору поставки зерна · 2 этап', 1800000, '2026-11-11', 'sber', [['a7', 1800000]], true],
    ['ОП-000022', 'ООО «ЗерноТрейд»', 'Предоплата за подсолнечник', 950000, '2026-11-13', 'rshb', [['a7', 950000]], true],
    ['ОП-000023', 'Субсидия', 'Возмещение части затрат на ГСМ', 600000, '2026-11-18', 'sber', [['a8', 600000]], false]
  ].map(function (r, i) {
    return { id: 'plan:' + (21 + i), number: r[0], vendor: r[1], purpose: r[2], amount: r[3], date: r[4], account: r[5], parts: r[6].map(function (x) { return { article: x[0], amount: x[1] }; }), posted: r[7], statusName: r[7] ? 'Проведен' : 'Не проведен', plan: true };
  });
  var receipts = [];
  var partsOf = { 'ЗП-000139': [['a8', 310000]], 'ЗП-000140': [['a1', 540000]], 'ЗП-000142': [['a1', 1680000]], 'ЗП-000143': [['a2', 2450000]], 'ЗП-000144': [['a3', 3200000]], 'ЗП-000145': [['a4', 980000]], 'ЗП-000146': [['a1', 1250000]], 'ЗП-000147': [['a5', 760000]], 'ЗП-000148': [['a1', 300000], ['a6', 125000]], 'ЗП-000149': [['a6', 640000]] };
  var payments = [
    ['ЗП-000139', 'ООО «ЭнергоСбыт»', 'Электроэнергия · октябрь', 310000, '2026-11-05', '2026-11-06', 'sber', '', 'Согласована'],
    ['ЗП-000140', 'ООО «АгроХим»', 'Средства защиты растений', 540000, '2026-11-06', '2026-11-06', 'rshb', 'Высокий', 'К оплате'],
    ['ЗП-000142', 'ООО «АгроХим»', 'Удобрения · осенняя обработка', 1680000, '2026-11-09', '2026-11-10', 'rshb', 'Высокий', 'Согласована'],
    ['ЗП-000143', 'ООО «ТопливоРегион»', 'Дизельное топливо · 40 тонн', 2450000, '2026-11-10', '2026-11-10', 'sber', 'Критический', 'К оплате'],
    ['ЗП-000144', 'Заработная плата', 'Производственные подразделения', 3200000, '2026-11-11', '2026-11-11', 'sber', 'Критический', 'К оплате'],
    ['ЗП-000145', 'АО «РоссельхозЛизинг»', 'Лизинг сельхозтехники', 980000, '2026-11-12', '2026-11-11', 'rshb', 'Высокий', 'Согласована'],
    ['ЗП-000146', 'ООО «Семена Юг»', 'Озимая пшеница · поставка', 1250000, '2026-11-12', '2026-11-13', 'rshb', '', 'Не согласована'],
    ['ЗП-000147', 'ФНС России', 'Налоги и обязательные платежи', 760000, '2026-11-13', '2026-11-13', 'sber', 'Критический', 'К оплате'],
    ['ЗП-000148', 'ООО «АгроЗапчасть»', 'Запасные части для комбайнов', 425000, '2026-11-13', '2026-11-16', 'vtb', '', 'Согласована'],
    ['ЗП-000149', 'ООО «Логистик Юг»', 'Перевозка урожая · ноябрь', 640000, '2026-11-14', '2026-11-16', 'vtb', '', 'Не согласована']
  ].map(function (r, i) {
    return { id: 'uuid-' + ({ 'ЗП-000139': 139, 'ЗП-000140': 140 }[r[0]] || (140 + i)), number: r[0], vendor: r[1], purpose: r[2], amount: r[3], date: r[4], due: r[5], account: r[6], priority: r[7], statusName: r[8], approved: r[8] !== 'Не согласована', posted: true, status: { 'Согласована': 'Согласована', 'К оплате': 'КОплате', 'Не согласована': 'НеСогласована' }[r[8]], parts: partsOf[r[0]].map(function (x) { return { article: x[0], amount: x[1] }; }) };
  });

  var RIGHTS = /rights=none/.test(location.search) ? { movePast: false, revoke: false } : { movePast: true, revoke: true };
  var LOCKS = {
    'uuid-140': { kind: 'approved', text: 'Заявка утверждена в реестре платежей № VL00-000013 от 06.11.2026.' },
    'uuid-143': { kind: 'pp', text: 'По заявке создано платежное поручение № 1021 от 09.11.2026.' },
    'uuid-147': { kind: 'approved', text: 'Заявка утверждена в реестре платежей № VL00-000013 от 06.11.2026.' }
  };
  payments.forEach(function (p) { if (p.id === 'uuid-143') p.pp = '№ 1021 от 09.11.2026'; });
  payments.forEach(function (p) { if (p.number === 'ЗП-000142') p.rejected = { reg: 'Реестр платежей № VL00-000014 от 06.11.2026', why: 'Сначала сверка с поставщиком', date: '06.11.2026 17:40' }; });
  function withLocks(list) {
    return list.map(function (p) {
      var lock = LOCKS[p.id] || (st.inRegister[p.id] ? { kind: 'approval', text: 'Заявка в реестре на согласовании: ' + st.inRegister[p.id] + '.' } : null);
      if (lock) p.lock = lock; return p;
    });
  }
  function weekends(a, b) { var out = []; for (var d = a; d <= b; d = add(d, 1)) if (!work(d)) out.push(d); return out; }
  function payload(warnings) {
    var dates = [], all = [], d = next(st.start, 1);
    while (dates.length < st.days) { if (work(d)) dates.push(d); d = add(d, 1); }
    var end = dates[dates.length - 1];
    for (d = st.start; d <= end; d = add(d, 1)) all.push(d);
    return {
      today: today, factDate: st.start < today ? st.start : today,
      period: { start: st.start, end: end, days: st.days, dates: dates, allDates: all },
      nonWorking: weekends(add(today, -120), add(end, 120)), calendarFrom: add(today, -120), calendarTo: add(end, 120),
      calendarSource: 'Демо · Пн–Пт', registerDays: ['2026-11-06', '2026-11-09'], errors: [], warnings: warnings || [],
      orgs: [{ id: 'o1', name: 'АПК «Зеленые поля»' }, { id: 'o2', name: 'ООО «АгроСервис»' }],
      accounts: JSON.parse(JSON.stringify(accounts)), receipts: receipts, incomes: JSON.parse(JSON.stringify(incomes)), planned: JSON.parse(JSON.stringify(planned.filter(function (x) { return x.date >= today && x.date <= end || st.draft[x.id]; }))), articles: articles, currency: '₽', statuses: [{ id: 'НеСогласована', name: 'Не согласована' }, { id: 'Согласована', name: 'Согласована' }, { id: 'КОплате', name: 'К оплате' }, { id: 'Отклонена', name: 'Отклонена' }], approvedStatuses: ['Согласована', 'КОплате'], registerStatus: 'Согласована', registers: st.registers, inRegister: st.inRegister, docTitles: { out: 'Заявка на расходование денежных средств', plan: 'Ожидаемое поступление денежных средств' },
      payments: withLocks(JSON.parse(JSON.stringify(payments))), rights: RIGHTS, approver: /approver=none/.test(location.search) ? '' : 'Петрова Е. А.', view: { byArticle: !/flat/.test(location.search) }, draft: JSON.parse(JSON.stringify(st.draft)), history: st.history
    };
  }
  function reload(w) { setTimeout(function () { window.appLoad(JSON.stringify(payload(w))); }, 30); }

  window.__demoPayload = function () { return payload(['Демо-режим: данные из макета, команды 1С имитируются']); };
  window.__bridge = function (cmd) {
    window.__lastCommand = cmd;
    if (cmd.action === 'period') {
      if (cmd.mode === 'next') st.start = shift(st.start, st.days);
      else if (cmd.mode === 'prev') st.start = shift(st.start, -st.days);
      else if (cmd.mode === 'today') st.start = today;
      else if (cmd.mode === 'day') { st.start = next(cmd.from || today, 1); st.days = 1; }
      else if (cmd.mode === 'size') st.days = cmd.days;
      else if (cmd.mode === 'custom') { st.start = next(cmd.from, 1); var n = 0; for (var d = st.start; d <= cmd.to; d = add(d, 1)) if (work(d)) n++; st.days = Math.max(n, 1); }
      reload();
    } else if (cmd.action === 'draft') {
      st.draft = cmd.draft;
    } else if (cmd.action === 'apply') {
      Object.keys(cmd.draft).forEach(function (id) {
        var v = cmd.draft[id], e = typeof v === 'string' ? { d: v } : v;
        payments.concat(planned).forEach(function (p) {
          if (p.id !== id) return;
          if (e.parts) {
            e.parts.forEach(function (pt, i) {
              if (i === 0) { p.date = pt.d; p.account = pt.a || p.account; var k = pt.s / p.amount; p.parts.forEach(function (x) { x.amount = Math.round(x.amount * k * 100) / 100; }); p.amount = pt.s; return; }
              var c = JSON.parse(JSON.stringify(p)); c.id = p.id + '-c' + i; c.number = p.number + '/' + (i + 1); c.date = pt.d; c.account = pt.a || c.account; c.amount = pt.s; c.parts = [{ article: p.parts[0].article, amount: pt.s }]; payments.push(c);
            });
            st.history.unshift({ text: p.number + ': разделена на ' + e.parts.length + ' части (применено в 1С)', time: new Date().toLocaleString('ru-RU') });
          } else {
            if (e.d) p.date = e.d; if (e.a) p.account = e.a;
            if (e.st) { if (p.plan) { p.posted = e.st === 'posted'; p.statusName = p.posted ? 'Проведен' : 'Не проведен'; } else { p.status = e.st; p.approved = e.st === 'Согласована' || e.st === 'КОплате'; p.statusName = { 'НеСогласована': 'Не согласована', 'Согласована': 'Согласована', 'КОплате': 'К оплате', 'Отклонена': 'Отклонена' }[e.st]; } }
            st.history.unshift({ text: p.number + ': изменено (применено в 1С)', time: new Date().toLocaleString('ru-RU') });
          }
        });
      });
      st.draft = {}; reload();
    } else if (cmd.action === 'sendRegister') {
      var title = 'Реестр платежей от ' + new Date().toLocaleDateString('ru-RU') + ' (' + cmd.ids.length + ')';
      cmd.ids.forEach(function (id) { st.inRegister[id] = title; });
      // в демо задача приходит «самому себе», чтобы можно было проверить утверждение
      st.registers.push({ task: 'task-' + (st.registers.length + 1), title: title, author: 'Казначей Иванова', date: new Date().toLocaleString('ru-RU'), comment: cmd.comment, ids: cmd.ids });
      window.appToast('Демо: задача на согласование создана'); reload();
    } else if (cmd.action === 'approveRegister') {
      payments.forEach(function (p) {
        if (cmd.ids.indexOf(p.id) < 0) return;
        if (cmd.mode === 'approve') { p.status = 'КОплате'; p.statusName = 'К оплате'; p.approved = true; }
        else { p.status = 'НеСогласована'; p.statusName = 'Не согласована'; p.approved = false; }
      });
      cmd.all.forEach(function (id) { delete st.inRegister[id]; });
      st.registers = st.registers.filter(function (r) { return r.task !== cmd.task; });
      window.appToast(cmd.mode === 'approve' ? 'Демо: реестр утвержден' : 'Демо: реестр возвращен'); reload();
    } else if (cmd.action === 'discard') {
      st.draft = {}; reload();
    } else if (cmd.action === 'reload') {
      reload();
    } else {
      window.appToast('Демо: в 1С здесь выполнится команда «' + cmd.action + '»');
    }
  };
})();
