# Сборка одного файла index.html (для демо-страницы и проверки): CSS и JS встраиваются
import pathlib, sys
w = pathlib.Path(__file__).parent / 'web'
h = (w / 'index.html').read_text(encoding='utf-8')
h = h.replace('<link rel="stylesheet" href="app.css">', '<style>\n' + (w / 'app.css').read_text(encoding='utf-8') + '</style>')
h = h.replace('<script src="mock.js"></script>', '<script>\n' + (w / 'mock.js').read_text(encoding='utf-8') + '</script>')
h = h.replace('<script src="app.js"></script>', '<script>\n' + (w / 'app.js').read_text(encoding='utf-8') + '</script>')
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else w.parent / 'dist' / 'index.html')
out.parent.mkdir(parents=True, exist_ok=True); out.write_text(h, encoding='utf-8'); print(out, len(h))
