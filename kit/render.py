"""Inline Tabler icons and export A4 PDFs with headless Chrome."""
import re, sys, asyncio, pathlib
from playwright.async_api import async_playwright
R = pathlib.Path(__file__).parent
def icon(m):
    f = R/'assets/icons'/f'{m.group(1)}.svg'
    if not f.exists(): print('missing icon', m.group(1)); return ''
    s = re.sub(r'<!--.*?-->', '', f.read_text(), flags=re.S)
    return re.sub(r'class="[^"]*"', '', s).replace('width="24"', '').replace('height="24"', '')
async def main(pairs):
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for src, pdf in pairs:
            html = re.sub(r'<i data-icon="([\w-]+)"(?: style="([^"]*)")?></i>', lambda m: icon(m).replace('<svg', f'<svg style="{m.group(2)}"' if m.group(2) else '<svg', 1), (R/src).read_text())
            tmp = R/src.replace('.html', '.built.html'); tmp.write_text(html)
            pg = await b.new_page(); await pg.goto(tmp.as_uri()); await pg.wait_for_timeout(1200)
            await pg.pdf(path=str(R/pdf), prefer_css_page_size=True, print_background=True); await pg.close()
            print('wrote', pdf)
        await b.close()
a = sys.argv[1:]; asyncio.run(main(list(zip(a[::2], a[1::2]))))
