"""Сборка HTML-макетов обработки VL_ПлатежныйКалендарь и страниц предпросмотра.

  python3 1c/tools/build_templates.py

templates-src/template_body.html + mockup_css.txt → extension/DataProcessor_VL_PaymentCalendar/Template_Shablon.html
templates-src/register_body.html                  → .../Template_ShablonReestra.html
templates-src/list_body.html                      → .../Template_ShablonSpiskaReestrov.html
Предпросмотр с демо-данными (demo.js, register_demo.js, list_demo.js) → 1c/preview/*.html — открываются в браузере.
Готовый макет вставляется в конфигураторе: обработка → Макеты → макет → «Текст» (выделить всё, вставить).
"""
import pathlib
ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC, EXT, PRE = ROOT / 'templates-src', ROOT / 'extension/DataProcessor_VL_PaymentCalendar', ROOT / 'preview'
rd = lambda p: (SRC / p).read_text(encoding='utf-8')
MARK = '<script>\n(function () {'

def write(tpl, template_name, demo, preview_name):
    assert '/*__PAYLOAD__*/null' in tpl, template_name
    (EXT / template_name).write_text(tpl, encoding='utf-8')
    prev = tpl.replace(MARK, '<script>\n' + rd(demo) + '\n</script>\n' + MARK, 1)
    assert prev != tpl, preview_name
    (PRE / preview_name).write_text(prev, encoding='utf-8')
    print('ok', template_name, len(tpl))

write(rd('template_body.html').replace('/*__MOCKUP_CSS__*/', rd('mockup_css.txt')), 'Template_Shablon.html', 'demo.js', 'Calendar_Preview.html')
write(rd('register_body.html'), 'Template_ShablonReestra.html', 'register_demo.js', 'Register_Preview.html')
write(rd('list_body.html'), 'Template_ShablonSpiskaReestrov.html', 'list_demo.js', 'RegisterList_Preview.html')
