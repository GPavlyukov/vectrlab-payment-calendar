// Демо-данные реестра для превью в браузере (в 1С не используется)
(function () {
  var rows = [
    { id: 'z142', number: 'ЕР00-000142', part: '', date: '2026-11-30', vendor: 'ООО «АгроХим»', purpose: 'Оплата за удобрения по счету №1187 от 20.11.2026 Сумма 1680000-00 руб. В т.ч. НДС (22%) 302950-82 руб.', priority: 'Высокий', article: 'Оплата поставщикам ТМЦ', accountId: 'a1', account: 'Россельхозбанк ··0936', amount: 1680000 },
    { id: 'z151', number: 'ЕР00-000160', part: '№151/2', date: '2026-11-30', vendor: 'ООО «ТехноСнаб»', purpose: 'Оплата за наконечники и шкаф по счету №54953793 от 05.11.2026 Сумма 206610-73 руб. В т.ч. НДС (22%) 37257-68 руб.', priority: '', article: 'Оплата поставщикам ТМЦ', accountId: 'a2', account: 'Сбербанк ··4411', amount: 206610.73 },
    { id: 'z145', number: 'ЕР00-000145', part: '', date: '2026-12-01', vendor: 'АО «РоссельхозЛизинг»', purpose: 'Лизинговый платеж по договору 77/24, декабрь 2026', priority: 'Высокий', article: 'Лизинговые платежи', accountId: 'a1', account: 'Россельхозбанк ··0936', amount: 980000 },
    { id: 'z148', number: 'ЕР00-000148', part: '', date: '2026-12-01', vendor: 'ИП Смирнов А. В.', purpose: 'Дизельное топливо, ноябрь', priority: '', article: 'ГСМ', accountId: 'a1', account: 'Россельхозбанк ··0936', amount: 450000 },
    { id: 'z150', number: 'ЕР00-000150', part: '', date: '2026-12-02', vendor: 'ООО «Агротранс»', purpose: 'Перевозка зерна, договор 17/26', priority: '', article: 'Транспортные услуги', accountId: 'a2', account: 'Сбербанк ··4411', amount: 760000 },
    { id: 'z153', number: 'ЕР00-000153', part: '', date: '2026-12-03', vendor: 'УФК по Липецкой обл. (ФНС)', purpose: 'Единый налоговый платёж. Без налога (НДС)', priority: 'Высокий', article: 'Налоги и сборы', accountId: 'a2', account: 'Сбербанк ··4411', amount: 760000 },
    { id: 'z155', number: 'ЕР00-000155', part: '', date: '2026-12-04', vendor: 'ООО «СтройДвор»', purpose: 'Ремонт кровли склада №2', priority: '', article: 'Ремонт зданий', accountId: 'a1', account: 'Россельхозбанк ··0936', amount: 1250000 }
  ];
  rows.forEach(function (r) { r.decision = ''; r.why = ''; r.status = 'Согласована'; r.statusName = 'Согласована'; r.pp = null; r.ppDate = r.date; });
  var st = {
    id: 'r12', title: 'Реестр платежей № VL00-000012 от 29.11.2026', status: 'НаСогласовании', statusName: 'На согласовании',
    org: 'АПК «Зеленые поля»', periodFrom: '2026-11-30', periodTo: '2026-12-04', author: 'Казначей Иванова', approver: 'Фин. директор Петров',
    comment: 'Прошу согласовать платежи на следующую неделю. Лизинг — крайний срок 1 декабря.', created: '29.11.2026, 10:42',
    decisionComment: '', decisionDate: '', currency: '₽', today: '2026-11-29', payDays: ['2026-11-30','2026-12-01','2026-12-02','2026-12-03','2026-12-04','2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-14','2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-21'],
    task: { id: 't1', author: 'Казначей Иванова', date: '29.11.2026, 10:42', deadline: '29.11.2026 23:59', done: false },
    canApprove: true, canPay: false, canRevoke: true, direct: { available: false, note: 'Будет доступно после настройки 1С:ДиректБанк для счетов организации' },
    rows: rows
  };
  function accounts() {
    var bal = { a1: 5400000, a2: 2300000 }, map = {}, list = [];
    st.rows.forEach(function (r) {
      var a = map[r.accountId]; if (!a) { a = map[r.accountId] = { id: r.accountId, title: r.account, balance: bal[r.accountId], total: 0, after: 0 }; list.push(a); }
      if (r.decision !== 'no' && r.decision !== 'rev') a.total += r.amount;
    });
    list.forEach(function (a) { a.after = a.balance - a.total; });
    return list;
  }
  function payload() { st.accounts = accounts(); return JSON.parse(JSON.stringify(st)); }
  window.__demoRegister = payload;
  var ppNo = 1201;
  window.__bridge = function (cmd) {
    setTimeout(function () {
      if (cmd.action === 'decide') {
        var ok = 0, no = 0;
        cmd.rows.forEach(function (d) { st.rows.forEach(function (r) { if (r.id === d.id) {
          if (d.v === 'part') { var rest = Math.round((r.amount - d.pay) * 100) / 100; r.partNote = d.pay.toLocaleString('ru-RU') + ' из ' + r.amount.toLocaleString('ru-RU') + ' ₽ сейчас, остаток ' + rest.toLocaleString('ru-RU') + ' ₽ на ' + d.restDate.split('-').reverse().join('.'); r.amount = d.pay; d.v = 'ok'; }
          r.decision = d.v; r.why = d.why || ''; r.status = d.v === 'ok' ? 'КОплате' : 'Согласована'; r.statusName = d.v === 'ok' ? 'К оплате' : 'Согласована'; if (d.v === 'ok') ok++; else no++; } }); });
        st.status = no === 0 ? 'Утвержден' : ok === 0 ? 'Возвращен' : 'УтвержденЧастично';
        st.statusName = no === 0 ? 'Утвержден' : ok === 0 ? 'Возвращен' : 'Утвержден частично';
        st.decisionComment = cmd.comment; st.decisionDate = '29.11.2026, 15:10'; st.canApprove = false; st.canPay = ok > 0;
        window.appLoad(payload()); window.appToast('Демо: решение отправлено, задача выполнена');
      } else if (cmd.action === 'revoke') {
        st.rows.forEach(function (r) { if (r.id === cmd.id) { r.decision = 'rev'; r.why = cmd.reason + ' (Казначей Иванова, 29.11.2026 16:05)'; r.status = 'Согласована'; r.statusName = 'Согласована'; } });
        var act = st.rows.filter(function (r) { return r.decision === 'ok'; });
        if (!act.length) { st.status = 'Возвращен'; st.statusName = 'Возвращен'; } else if (act.every(function (r) { return r.pp; })) { st.status = 'ПлатежкиСозданы'; st.statusName = 'Платёжки созданы'; } else { st.status = 'УтвержденЧастично'; st.statusName = 'Утвержден частично'; }
        window.appLoad(payload()); window.appToast('Демо: заявка отозвана из реестра');
      } else if (cmd.action === 'createPayments') {
        var n = 0;
        st.rows.forEach(function (r) { if (cmd.ids.indexOf(r.id) >= 0 && !r.pp) { r.pp = { id: 'pp' + ppNo, title: 'ПП №' + (ppNo++) + ' от ' + r.ppDate.slice(8, 10) + '.' + r.ppDate.slice(5, 7), posted: false }; n++; } });
        if (st.rows.every(function (r) { return r.decision !== 'ok' || r.pp; })) { st.status = 'ПлатежкиСозданы'; st.statusName = 'Платёжки созданы'; }
        window.appLoad(payload()); window.appToast('Демо: создано платёжных поручений — ' + n + (cmd.openExchange ? '; открыт «Обмен с банком»' : ''));
      } else {
        window.appToast('Демо: команда «' + cmd.action + '»' + (cmd.kind ? ' (' + cmd.kind + ')' : ''));
      }
    }, 120);
  };
})();
