import qr_py as Q, qrcode, random, string, cv2, numpy as np
from qrcode.util import QRData, MODE_8BIT_BYTE
from qrcode.constants import ERROR_CORRECT_M
from test_qr import img
def lib(p,v,m):
    q=qrcode.QRCode(version=v,error_correction=ERROR_CORRECT_M,mask_pattern=m,border=0)
    q.add_data(QRData(p.encode(),mode=MODE_8BIT_BYTE)); q.make(fit=False)
    return [''.join('1' if x else '0' for x in r) for r in q.modules]
random.seed(1)
ps=[]
for L in [1,10,17,30,60,90,130,160,200,250,330,400,500,660]:
    ps.append(''.join(random.choice(string.ascii_letters+string.digits+':/?&=%-_.') for _ in range(L)))
ps.append('A'*600)
det=cv2.QRCodeDetector()
for p in ps:
    rows=Q.МатрицаQR(p); v=(len(rows)-17)//4
    ds=[sum(a!=b for r1,r2 in zip(rows,lib(p,v,m)) for a,b in zip(r1,r2)) for m in range(8)]
    # decode library's own rendering with same mask for comparison
    l=lib(p,v,ds.index(min(ds)))
    d2=det.detectAndDecode(img(l))[0]==p
    d3=det.detectAndDecode(img(rows,scale=6))[0]==p
    print(len(p), v, 'mindiff', min(ds), 'lib-decodes', d2, 'mine@6', d3)
