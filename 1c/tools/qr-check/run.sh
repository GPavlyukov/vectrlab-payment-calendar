#!/usr/bin/env bash
# Проверка QR-кодировщика из общего модуля VL_МобильноеСогласование без 1С:
# область «QRКод» переводится в Python (bsl2py.py), коды строятся и распознаются OpenCV,
# матрицы сверяются побитно с библиотекой qrcode.   pip install opencv-python qrcode numpy
set -euo pipefail
cd "$(dirname "$0")"
MOD=../../extension/CommonModule_VL_MobilnoeSoglasovanie/Module.bsl
sed -n '/^#Область QRКод/,/^#КонецОбласти/p' "$MOD" > /tmp/qr_region.bsl
python3 bsl2py.py /tmp/qr_region.bsl > qr_py.py
python3 test_qr.py
python3 cmp3.py | grep -v "^v"
