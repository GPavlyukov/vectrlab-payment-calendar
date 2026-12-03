"""Снимки экранов мобильного приложения для инструкции (интерфейс mobile/web с имитацией Android-части)."""
import asyncio, pathlib, subprocess, sys
from playwright.async_api import async_playwright
ROOT = pathlib.Path(__file__).resolve().parents[2]
IMG = pathlib.Path(__file__).resolve().parent / 'img'
PAGE = pathlib.Path('/tmp/km_app.html')
subprocess.run([sys.executable, str(ROOT / 'mobile/build_single.py'), str(PAGE)], check=True)
NATIVE = r"""
let mock=null, conn=null, vpnState='noprofile';
window.VLNative={call(j){const r=JSON.parse(j);
 setTimeout(()=>{ if(!mock) mock=VLMock.createMock(); let res={}; const a=r.args||{};
  switch(r.op){
   case 'getConnection': res={connected:!!conn}; break;
   case 'vpnState': res={state:vpnState}; break;
   case 'pickOvpn': res={name:'petrov.ovpn',server:'vpn.example.ru:1194',routes:['10.10.0.0/16'],certUntil:'31.12.2027',needsKeyPassword:true}; vpnState='disconnected'; break;
   case 'vpnConnect': vpnState='connected'; res={state:'connected'}; break;
   case 'scanQr': res={text: mock.issueDevice('http://10.10.1.5/erp/hs/vlpay')}; break;
   case 'saveConnection': conn=a; res={ok:true}; break;
   case 'appInfo': res={model:'HUAWEI MatePad 11',os:'Android 12',version:'0.9.3'}; break;
   case 'http': { const h={'X-VL-Device':conn.device,Authorization:'Bearer '+conn.key}; if(a.etag) h['If-None-Match']=a.etag;
       const x=mock.handle(a.method,a.path,h,a.body?JSON.parse(a.body):null); res={status:x.status,body:x.body?JSON.stringify(x.body):'',etag:x.etag||''}; break; }
   case 'listen': res={text:'оплатить после сверки актов', offline:true}; break;
   default: res={ok:true};
  }
  VL.onNative(r.id, JSON.stringify(res)); if (r.op==='vpnConnect') VL.onEvent('vpn', JSON.stringify({state:'connected'})); }, 20);}};
"""
async def main():
    async with async_playwright() as p:
        br = await p.chromium.launch()
        pg = await br.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        await pg.add_init_script(NATIVE)
        await pg.goto(PAGE.as_uri()); await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(IMG / 'm01_vpn_empty.png'))
        await pg.click('[data-act="pick-ovpn"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(IMG / 'm02_vpn_profile.png'))
        await pg.click('[data-act="vpn-connect"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(IMG / 'm03_qr.png'))
        await pg.click('[data-act="scan"]'); await pg.wait_for_timeout(900)
        await pg.wait_for_selector('#toast.hidden', state='attached', timeout=6000)
        await pg.screenshot(path=str(IMG / 'm04_list.png'))
        await pg.click('[data-id="r-14"]'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=str(IMG / 'm05_register.png'))
        await pg.click('[data-act="ok"][data-id="z-151"]')
        await pg.click('[data-act="no"][data-id="z-139"]'); await pg.wait_for_timeout(150)
        await pg.click('.sheet [data-act="reason"] >> nth=1'); await pg.wait_for_timeout(100)
        await pg.screenshot(path=str(IMG / 'm06_reject.png'))
        await pg.click('[data-act="no-save"]')
        await pg.click('[data-act="part"][data-id="z-140"]'); await pg.wait_for_timeout(150)
        for _ in range(7): await pg.click('[data-act="key"][data-k="⌫"]')
        for k in ['3', '000', '0', '0']: await pg.click(f'[data-act="key"][data-k="{k}"]')
        await pg.screenshot(path=str(IMG / 'm07_part.png'))
        await pg.click('[data-act="part-save"]'); await pg.wait_for_timeout(150)
        await pg.evaluate("document.querySelector('.item.part')&&document.querySelector('.item.part').scrollIntoView({block:'center'})")
        await pg.screenshot(path=str(IMG / 'm08_decided.png'))
        await pg.click('[data-act="approve-rest"]'); await pg.wait_for_timeout(150)
        await pg.click('[data-act="send"]'); await pg.wait_for_timeout(150)
        await pg.fill('#sendComment', 'ЭнергоСбыт — после сверки')
        await pg.screenshot(path=str(IMG / 'm09_send.png'))
        await pg.click('[data-act="send-go"]'); await pg.wait_for_timeout(900)
        await pg.evaluate("document.getElementById('toast').classList.add('hidden')")
        await pg.click('[data-act="close"]'); await pg.click('[data-act="tab"][data-tab="recent"]'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=str(IMG / 'm10_recent.png'))
        await pg.click('[data-act="nav"][data-to="settings"]'); await pg.wait_for_timeout(200)
        await pg.screenshot(path=str(IMG / 'm11_settings.png'))
        tb = await br.new_page(viewport={'width': 1280, 'height': 800})
        await tb.goto(PAGE.as_uri() + '?demo=1'); await tb.wait_for_timeout(900)
        await tb.click('[data-id="r-13"]'); await tb.wait_for_timeout(500)
        await tb.screenshot(path=str(IMG / 'm12_tablet.png'))
        await br.close()
asyncio.run(main())
print('ok')
