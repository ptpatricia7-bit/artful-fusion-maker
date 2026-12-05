import asyncio
from pathlib import Path
Path('/tmp/browser/usdt-plans').mkdir(parents=True, exist_ok=True)
from playwright.async_api import async_playwright

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(permissions=['clipboard-read','clipboard-write'])
        page = await context.new_page()
        errors=[]
        page.on('pageerror', lambda error: errors.append(str(error)))
        await page.goto('http://localhost:8080/planos', wait_until='networkidle')
        for i, plan in enumerate(['Mensal','Trimestral','Anual']):
            await page.get_by_role('button',name='Pagar com USDT',exact=True).nth(i).click()
            dialog=page.get_by_role('dialog')
            wallet=dialog.get_by_label('Endereço da carteira USDT')
            await wallet.wait_for()
            value=await wallet.input_value()
            assert value and value.startswith('0x')
            await dialog.get_by_role('button',name='Copiar carteira').click()
            await dialog.get_by_role('status').wait_for()
            assert await page.evaluate('navigator.clipboard.readText()')==value
            link=await dialog.get_by_role('link',name='Confirmar valor e enviar comprovante').get_attribute('href')
            from urllib.parse import unquote
            assert link and 'BEP20' in unquote(link) and plan in unquote(link)
            await page.wait_for_timeout(350)
            await dialog.screenshot(path=f'/tmp/browser/usdt-plans/{plan}.png')
            await page.keyboard.press('Escape')
        await page.set_viewport_size({'width':759,'height':602})
        await page.get_by_role('button',name='Pagar com USDT',exact=True).first.click()
        await page.get_by_label('Endereço da carteira USDT').wait_for()
        await page.wait_for_timeout(350)
        await page.screenshot(path='/tmp/browser/usdt-plans/mobile.png')
        assert not errors, errors
        print('Três planos: carteira salva carregada, cópia confirmada e WhatsApp com plano/BEP20; sem erros de página.')
        await browser.close()

asyncio.run(main())
