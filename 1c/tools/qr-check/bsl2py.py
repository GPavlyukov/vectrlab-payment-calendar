"""Минимальный транслятор подмножества BSL в Python — только для проверки чистой логики модулей
(QR-кодировщик, разбор запросов). Не поддерживает весь язык: блоки, выражения, массивы, строки."""
import re, sys

KW = {
    'Истина': 'True', 'Ложь': 'False', 'Неопределено': 'None',
}

def conv_expr(e):
    # строки BSL "..." с "" внутри → питоновские литералы
    out = []; i = 0
    while i < len(e):
        c = e[i]
        if c == '"':
            j = i + 1; buf = ''
            while True:
                if e[j] == '"':
                    if j + 1 < len(e) and e[j+1] == '"':
                        buf += '"'; j += 2; continue
                    break
                buf += e[j]; j += 1
            out.append(('S', buf)); i = j + 1
        else:
            j = i
            while j < len(e) and e[j] != '"': j += 1
            out.append(('C', e[i:j])); i = j
    res = ''
    for kind, t in out:
        if kind == 'S':
            res += repr(t); continue
        t = re.sub(r'<>', ' != ', t)
        t = re.sub(r'(?<![<>!=])=(?!=)', ' == ', t)
        t = re.sub(r'(?<![\wА-Яа-яЁё])(И)(?![\wА-Яа-яЁё])', ' and ', t)
        t = re.sub(r'(?<![\wА-Яа-яЁё])(Или|ИЛИ)(?![\wА-Яа-яЁё])', ' or ', t)
        t = re.sub(r'(?<![\wА-Яа-яЁё])(Не|НЕ)(?![\wА-Яа-яЁё])', ' not ', t)
        t = re.sub(r'Новый Массив\(\)', 'Массив()', t)
        t = re.sub(r'Новый Массив\(', 'Массив.n(', t)
        t = re.sub(r'Новый Массив', 'Массив()', t)
        t = re.sub(r'Новый Соответствие', 'Соответствие()', t)
        t = re.sub(r'Новый Структура', 'Структура', t)
        t = t.replace('?(', 'IIF(')
        for k, v in KW.items():
            t = re.sub(r'(?<![\wА-Яа-яЁё])' + k + r'(?![\wА-Яа-яЁё])', v, t)
        res += t
    return res

def translate(src):
    lines = src.split('\n')
    # склейка продолжений: строка, не заканчивающаяся ; и не ключевая, — продолжение
    py = ['from bslrt import *', '']
    ind = 0
    buf = ''
    def emit(s):
        py.append('    ' * ind + s)
    stmts = []
    for raw in lines:
        l = raw.strip()
        if '//' in l:
            # убрать комментарий вне строк
            q = False; cut = None
            for k, ch in enumerate(l):
                if ch == '"': q = not q
                if not q and l[k:k+2] == '//': cut = k; break
            if cut is not None: l = l[:cut].strip()
        if not l or l.startswith('#') or l.startswith('&'):
            continue
        buf = (buf + ' ' + l).strip() if buf else l
        if re.match(r'^(Функция|Процедура)\b', buf) and buf.endswith(')') or buf.endswith(')Экспорт') or buf.endswith(') Экспорт'):
            stmts.append(buf); buf = ''; continue
        if re.search(r'(Тогда|Цикл|Иначе|КонецЕсли;|КонецЦикла;|КонецФункции|КонецПроцедуры|;)$', buf):
            stmts.append(buf); buf = ''
    for s in stmts:
        m = re.match(r'^(Функция|Процедура)\s+([\wА-Яа-яЁё]+)\((.*)\)\s*(Экспорт)?$', s)
        if m:
            params = []
            for p in [x.strip() for x in m.group(3).split(',') if x.strip()]:
                p = p.replace('Знач ', '')
                if '=' in p:
                    a, b = p.split('=', 1); params.append(a.strip() + '=' + conv_expr(b.strip()))
                else:
                    params.append(p)
            emit(f'def {m.group(2)}({", ".join(params)}):'); ind += 1; emit('pass'); continue
        if s in ('КонецФункции', 'КонецПроцедуры'):
            ind -= 1; py.append(''); continue
        if s.startswith('КонецЕсли') or s.startswith('КонецЦикла'):
            ind -= 1; continue
        m = re.match(r'^Если (.*) Тогда$', s)
        if m: emit(f'if {conv_expr(m.group(1))}:'); ind += 1; continue
        m = re.match(r'^ИначеЕсли (.*) Тогда$', s)
        if m: ind -= 1; emit(f'elif {conv_expr(m.group(1))}:'); ind += 1; continue
        if s == 'Иначе':
            ind -= 1; emit('else:'); ind += 1; continue
        m = re.match(r'^Для Каждого (\S+) Из (.*) Цикл$', s)
        if m: emit(f'for {m.group(1)} in {conv_expr(m.group(2))}:'); ind += 1; continue
        m = re.match(r'^Для (\S+) = (.*) По (.*) Цикл$', s)
        if m:
            emit(f'for {m.group(1)} in range(int({conv_expr(m.group(2))}), int({conv_expr(m.group(3))}) + 1):'); ind += 1; continue
        m = re.match(r'^Пока (.*) Цикл$', s)
        if m: emit(f'while {conv_expr(m.group(1))}:'); ind += 1; continue
        body = s[:-1] if s.endswith(';') else s
        if body == 'Прервать': emit('break'); continue
        if body == 'Продолжить': emit('continue'); continue
        if body.startswith('Возврат'):
            emit('return ' + conv_expr(body[7:].strip())); continue
        if body.startswith('ВызватьИсключение'):
            emit('raise Exception(' + conv_expr(body[len('ВызватьИсключение'):].strip() or "''") + ')'); continue
        m = re.match(r'^([\wА-Яа-яЁё\.\[\]\(\) +\-*/%"]+?)\s=\s(.*)$', body)
        if m and not m.group(1).strip().startswith('('):
            emit(f'{conv_expr(m.group(1))} = {conv_expr(m.group(2))}'); continue
        emit(conv_expr(body))
    return '\n'.join(py)

if __name__ == '__main__':
    print(translate(open(sys.argv[1], encoding='utf-8').read()))
