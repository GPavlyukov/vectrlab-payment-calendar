import asyncio, datetime
from playwright.async_api import async_playwright
import pathlib
ROOT = pathlib.Path(__file__).resolve().parents[2]
CAL=(ROOT/'1c/preview/Calendar_Preview.html').as_uri()
LST=(ROOT/'1c/preview/RegisterList_Preview.html').as_uri()
REG=(ROOT/'1c/preview/Register_Preview.html').as_uri()
async def newpage(b, url, w=1440, h=920, fixed=True):
    pg = await b.new_page(viewport={'width':w,'height':h}, device_scale_factor=1)
    if fixed: await pg.clock.set_fixed_time(datetime.datetime(2026,11,9,10,0))
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e))); pg.errs=errs
    await pg.goto(url); await pg.wait_for_timeout(400)
    await pg.add_style_tag(content='#warnings{display:none!important}')
    await pg.wait_for_timeout(100); return pg
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        pg = await newpage(b, CAL)
        await pg.screenshot(path='img/c01_main.png')
        await pg.click('#toggleAll'); await pg.wait_for_timeout(100)
        await pg.screenshot(path='img/c02_expanded.png')
        # период
        await pg.click('#periodSize'); await pg.wait_for_timeout(100)
        bb = await pg.eval_on_selector('#periodSize','e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]}')
        await pg.screenshot(path='img/c03_period.png', clip={'x':max(0,bb[0]-360),'y':max(0,bb[1]-20),'width':720,'height':260})
        await pg.keyboard.press('Escape')
        await pg.click('#periodField'); await pg.wait_for_timeout(150)
        await pg.screenshot(path='img/c04_picker.png', clip={'x':0,'y':0,'width':1440,'height':560})
        await pg.click('#dpCancel'); await pg.wait_for_timeout(100)
        # карточка позиции
        await pg.click('.marker[data-item="uuid-148#0"]'); await pg.wait_for_timeout(150)
        await (await pg.query_selector('#dateModal .modal-box, .modal.show .modal-box')).screenshot(path='img/c05_card.png')
        await pg.click('#dateSplit'); await pg.wait_for_timeout(150)
        await pg.click('#splitEqual'); await pg.wait_for_timeout(100)
        await (await pg.query_selector('.modal.show .modal-box')).screenshot(path='img/c06_split.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        try: await pg.click('#splitCancel', timeout=500)
        except Exception: pass
        try: await pg.click('#dateCancel', timeout=500)
        except Exception: pass
        # перенос и черновик
        await pg.locator('.marker[data-item="uuid-147#0"]').drag_to(pg.locator('.cell[data-row="out:uuid-147:a5"][data-date="2026-11-12"]')); await pg.wait_for_timeout(200)
        await pg.evaluate('window.scrollTo(0,0)'); await pg.wait_for_timeout(100)
        await pg.screenshot(path='img/c07_draft.png', clip={'x':0,'y':180,'width':1440,'height':420})
        # панель счетов при перетаскивании
        await pg.evaluate("""()=>{const m=document.querySelector('.marker[data-item="uuid-148#0"]'); const dt=new DataTransfer(); window.__dt=dt; m.dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:dt}));}""")
        await pg.wait_for_timeout(150)
        bb=await pg.eval_on_selector('#accPanel','e=>{const r=e.getBoundingClientRect();return [r.y+scrollY,r.height]}')
        await pg.screenshot(path='img/c08_accpanel.png', full_page=True, clip={'x':0,'y':max(0,bb[0]-160),'width':1440,'height':bb[1]+260})
        await pg.evaluate("""()=>{const m=document.querySelector('.marker[data-item="uuid-148#0"]'); m.dispatchEvent(new DragEvent('dragend',{bubbles:true,dataTransfer:window.__dt}));}""")
        await pg.wait_for_timeout(100)
        # групповой выбор и карточка
        for k in ['uuid-142#0','uuid-145#0']:
            await pg.click(f'.marker[data-item="{k}"]', modifiers=['Control']); await pg.wait_for_timeout(60)
        await pg.screenshot(path='img/c09_select.png', full_page=True, clip={'x':0,'y':180,'width':1440,'height':700})
        await pg.click('.marker[data-item="uuid-142#0"]', button='right'); await pg.wait_for_timeout(150)
        await (await pg.query_selector('#groupModal .modal-box')).screenshot(path='img/c10_group.png')
        await pg.keyboard.press('Escape'); await pg.wait_for_timeout(100)
        await pg.mouse.click(700, 30); await pg.wait_for_timeout(100)
        # история
        try:
            await pg.click('#navHistory', timeout=1000); await pg.wait_for_timeout(150)
            await (await pg.query_selector('.modal.show .modal-box')).screenshot(path='img/c11_history.png'); await pg.keyboard.press('Escape')
        except Exception as e: print('history', e)
        # реестр на отправку
        pg2 = await newpage(b, CAL)
        await pg2.click('#export'); await pg2.wait_for_timeout(200)
        await pg2.fill('#regComment','Прошу согласовать платежи на неделю')
        await (await pg2.query_selector('.modal.show .modal-box')).screenshot(path='img/c12_register_send.png')
        await pg2.click('#regSend'); await pg2.wait_for_timeout(200)
        await pg2.screenshot(path='img/c13_badge.png', clip={'x':0,'y':0,'width':1440,'height':420})
        # счета
        await pg2.click('.bank-head[data-bank="Сбербанк"]'); await pg2.wait_for_timeout(100)
        # форма реестра
        pr = await newpage(b, REG, 1320, 900, fixed=False)
        await pr.screenshot(path='img/r01_approve.png', full_page=True)
        await pr.click('#allOk'); await pr.click('button[data-dec="no"][data-id="z155"]'); await pr.wait_for_timeout(80)
        await pr.fill('[data-why="z155"]','Ремонт склада — после закрытия года'); await pr.fill('#decComment','Ремонт склада переносим')
        await pr.screenshot(path='img/r02_decided.png', full_page=True)
        await pr.click('#sendDecision'); await pr.wait_for_timeout(400)
        await pr.screenshot(path='img/r03_after.png', full_page=True)
        await pr.click('#makePay'); await pr.wait_for_timeout(200)
        await pr.screenshot(path='img/r04_pay.png')
        await pr.click('#payCreate'); await pr.wait_for_timeout(400)
        await pr.screenshot(path='img/r05_paid.png', full_page=True)
        # блокировки и просроченные
        ps = await newpage(b, CAL)
        await ps.click('#toggleAll'); await ps.wait_for_timeout(100)
        await ps.click('.marker[data-item="uuid-147#0"]'); await ps.wait_for_timeout(150)
        await (await ps.query_selector('#dateModal .modal-box')).screenshot(path='img/s01_lock_card.png')
        await ps.click('#dateCancel'); await ps.wait_for_timeout(80)
        await ps.click('#prev'); await ps.wait_for_timeout(300); await ps.click('#toggleAll'); await ps.wait_for_timeout(100)
        bb = await ps.eval_on_selector('.marker[data-item="uuid-140#0"]','e=>{const r=e.getBoundingClientRect();return [r.y+scrollY]}')
        await ps.screenshot(path='img/s02_overdue.png', full_page=True, clip={'x':0,'y':max(0,bb[0]-300),'width':1440,'height':420})
        await ps.click('.marker[data-item="uuid-140#0"]'); await ps.wait_for_timeout(150)
        await (await ps.query_selector('#dateModal .modal-box')).screenshot(path='img/s03_overdue_card.png')
        await ps.click('#dateCancel')
        pv = await newpage(b, REG, 1320, 900, fixed=False)
        await pv.click('#allOk'); await pv.click('#sendDecision'); await pv.wait_for_timeout(400)
        await pv.click('[data-revoke="z155"]'); await pv.wait_for_timeout(100)
        await pv.fill('#revReason', 'Ошибка в сумме счета, заявку исправим и включим в следующий реестр')
        await (await pv.query_selector('#revShade .modal')).screenshot(path='img/s04_revoke.png')
        await pv.click('#revOk'); await pv.wait_for_timeout(400)
        bb = await pv.eval_on_selector('tr.rev','e=>{const r=e.getBoundingClientRect();return [r.y+scrollY]}')
        await pv.screenshot(path='img/s05_revoked.png', full_page=True, clip={'x':0,'y':max(0,bb[0]-330),'width':1320,'height':420})
        for x in (ps,pv): print(x.errs)
        pl = await newpage(b, LST, 1440, 640, fixed=False)
        await pl.click('tr[data-id]'); await pl.wait_for_timeout(100)
        await pl.screenshot(path='img/l01_list.png')
        for x in (pg,pg2,pr,pl): print(x.errs)
        await b.close()
asyncio.run(main())
