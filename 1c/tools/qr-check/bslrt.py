class Массив(list):
    @classmethod
    def n(cls, k): return cls([None]*int(k))
    def Добавить(self, x): self.append(x)
    def Количество(self): return len(self)
    def ВГраница(self): return len(self)-1
    def Удалить(self, i): self.pop(int(i))
    def Вставить(self, i, x): self.insert(int(i), x)
    def Найти(self, x):
        try: return self.index(x)
        except ValueError: return None
def IIF(c,a,b): return a if c else b
def Мин(*a): return min(a)
def Макс(*a): return max(a)
def Цел(x): return int(x)
def ПобитовоеИсключительноеИли(a,b): return int(a)^int(b)
def ПроверитьБит(n,b): return bool((int(n)>>int(b))&1)
def СтрСоединить(a, sep=''): return sep.join(a)
def Сред(s, start, n=None):
    start=int(start)-1
    return s[start:] if n is None else s[start:start+int(n)]
def XMLСтрока(v):
    if isinstance(v,bool): return 'true' if v else 'false'
    if isinstance(v,float) and v.is_integer(): v=int(v)
    return str(v)
def Число(s): 
    f=float(s); return int(f) if f.is_integer() else f
def СтрРазделить(s, sep, inc=True):
    parts=s.split(sep)
    return Массив(parts if inc else [p for p in parts if p])
def СтрНайти(s, sub, d=None, start=1):
    i=s.find(sub, int(start)-1); return i+1
class _E: pass
КодировкаТекста=_E(); КодировкаТекста.UTF8='utf-8'
НаправлениеПоиска=_E(); НаправлениеПоиска.СНачала=1
class _Buf:
    def __init__(s,b): s.b=b; s.Размер=len(b)
    def Получить(s,i): return s.b[int(i)]
def ПолучитьБуферДвоичныхДанныхИзСтроки(t, enc, bom): return _Buf(t.encode('utf-8'))
