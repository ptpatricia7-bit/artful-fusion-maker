import asyncio
from pathlib import Path
from playwright.async_api import async_playwright
from lovable_playwright_defaults import signed_in_context

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await signed_in_context(browser, viewport={"width":759,"height":602})
        page = await context.new_page()
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        await page.goto('http://localhost:8080/admin',wait_until='domcontentloaded')
        wallet=page.get_by_label('Endereço público da carteira USDT')
        network=page.get_by_label('Rede de recebimento')
        await wallet.wait_for(timeout=30000)
        await page.get_by_label('Plano contratado').locator('option').first.wait_for(state='attached')
        original=await wallet.input_value()
        pix=await page.get_by_label('Chave Pix', exact=True).input_value()
        try:
            await wallet.fill('0x0000000000000000000000000000000000000001')
            assert await network.input_value()=='BEP20'
            await page.get_by_role('button',name='Salvar dados de USDT').click()
            await page.get_by_text('Dados de USDT salvos.',exact=True).wait_for()
            await page.reload(wait_until='domcontentloaded')
            await wallet.wait_for(timeout=30000)
            await page.get_by_label('Plano contratado').locator('option').first.wait_for(state='attached')
            await page.wait_for_function("document.querySelector('input[placeholder=\"0x…\"]').value === '0x0000000000000000000000000000000000000001'")
            assert await network.input_value()=='BEP20'
            assert await page.get_by_label('Chave Pix',exact=True).input_value()==pix
            await page.get_by_role('heading',name='Recebimento em USDT').scroll_into_view_if_needed()
            await page.get_by_role('heading',name='Recebimento em USDT').locator('..').screenshot(path='/tmp/browser/usdt/verified-section.png')
            print('USDT salvo e lido após recarregar; BEP20 confirmado; Pix preservado.')
            assert not errors,errors
        finally:
            await wallet.fill(original)
            await page.get_by_role('button',name='Salvar dados de USDT').click()
            await page.get_by_text('Dados de USDT salvos.',exact=True).wait_for()
            await browser.close()

asyncio.run(main())
