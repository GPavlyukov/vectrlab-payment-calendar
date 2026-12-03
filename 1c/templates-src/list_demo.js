// Демо-данные списка реестров (в 1С не используется)
(function () {
  var st = { НаСогласовании: 'На согласовании', Утвержден: 'Утвержден', УтвержденЧастично: 'Утвержден частично', Возвращен: 'Возвращен', ПлатежкиСозданы: 'Платёжки созданы', Оплачен: 'Оплачен' };
  function r(n, date, created, from, to, org, status, count, ok, no, pp, amount, dec, comment) {
    return { id: 'r' + n, number: 'VL00-0000' + n, date: date, created: created, periodFrom: from, periodTo: to, org: org, author: 'Казначей Иванова', approver: 'Фин. директор Петров',
      status: status, statusName: st[status], count: count, approved: ok, rejected: no, pp: pp, amount: amount, decisionDate: dec, comment: comment };
  }
  var items = [
    r(14, '2026-12-01', '01.12.2026 09:40', '2026-12-01', '2026-12-04', 'АПК «Зеленые поля»', 'НаСогласовании', 6, 0, 0, 0, 3216610.73, '', 'Платежи первой недели декабря'),
    r(13, '2026-11-27', '27.11.2026 16:05', '2026-11-30', '2026-12-02', 'ООО «АгроСервис»', 'Утвержден', 3, 3, 0, 0, 1185000, '27.11.2026 18:20', ''),
    r(12, '2026-11-24', '24.11.2026 10:42', '2026-11-25', '2026-11-27', 'АПК «Зеленые поля»', 'ПлатежкиСозданы', 7, 6, 1, 6, 6086610.73, '24.11.2026 15:10', 'Ремонт склада переносим'),
    r(11, '2026-11-17', '17.11.2026 11:15', '2026-11-18', '2026-11-20', 'АПК «Зеленые поля»', 'Оплачен', 5, 5, 0, 5, 2450000, '17.11.2026 13:02', ''),
    r(10, '2026-11-10', '10.11.2026 09:12', '2026-11-11', '2026-11-13', 'ООО «АгроСервис»', 'Возвращен', 2, 0, 2, 0, 380000, '10.11.2026 17:44', '')
  ];
  var statuses = Object.keys(st).map(function (k) { return { name: k, title: st[k] }; });
  window.__demoList = function () { return { period: '3m', periodText: 'Последние 3 месяца', currency: '₽', items: items, statuses: statuses }; };
  window.__bridge = function (cmd) {
    setTimeout(function () {
      if (cmd.action === 'period') { var d = window.__demoList(); d.period = cmd.period; window.appLoad(d); }
    }, 80);
  };
})();
