import sys, cv2, numpy as np, random, string
sys.setrecursionlimit(10000)
import qr_py as Q
det = cv2.QRCodeDetector()
def img(rows, scale=8):
    n=len(rows); N=n+8
    a=np.full((N*scale,N*scale),255,np.uint8)
    for r,row in enumerate(rows):
        for c,ch in enumerate(row):
            if ch=='1': a[(r+4)*scale:(r+5)*scale,(c+4)*scale:(c+5)*scale]=0
    return a
payloads=['HELLO','vlpay://connect?u=http%3A%2F%2F10.10.1.5%2Ferp%2Fhs%2Fvlpay&d=6f1c2a3b-1d2e-4f50-9a8b-7c6d5e4f3a21&k=Xq3_vN8-PZ0aQwErTyUiOpAsDfGhJkLzXcVbNm1234q',
 'Проверка UTF-8 кириллицы', 'x'*100, 'y'*300, 'A'*600]
random.seed(1)
for L in [1,10,17,30,60,90,130,160,200,250,330,400,500,660]:
    payloads.append(''.join(random.choice(string.ascii_letters+string.digits+':/?&=%-_.') for _ in range(L)))
ok=0
for p in payloads:
    rows=Q.МатрицаQR(p); v=(len(rows)-17)//4
    data,pts,_=det.detectAndDecode(img(rows))
    good = data==p
    ok+=good
    print(f'v{v:2d} len{len(p.encode()):4d} {"OK " if good else "FAIL"} {data[:40]!r}')
print(ok,'/',len(payloads))
open('/tmp/qr.svg','w').write(Q.SVGQR(payloads[1]))
