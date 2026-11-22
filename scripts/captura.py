# Captura una escena: python scripts/captura.py <hash> [ancho alto espera_ms] [js] [espera2_ms] [salida.png]
# Requiere: pip install playwright && playwright install chromium; antes, npm run build.
# Uso: python3 scripts/captura.py <hash> [ancho alto espera_ms] [js_extra]
import sys, asyncio
from playwright.async_api import async_playwright
import os
from pathlib import Path
RAIZ = Path(__file__).resolve().parent.parent
APP = (RAIZ / 'dist' / 'index.html').as_uri()
CHROME = os.environ.get('CHROME')  # opcional: ruta a Chrome; si no, usa el Chromium de Playwright
def lanzar(p):
    args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    return p.chromium.launch(executable_path=CHROME, args=args) if CHROME else p.chromium.launch(args=args)

hsh = sys.argv[1]
w = int(sys.argv[2]) if len(sys.argv) > 2 else 1440
h = int(sys.argv[3]) if len(sys.argv) > 3 else 900
espera = int(sys.argv[4]) if len(sys.argv) > 4 else 2500
extra = sys.argv[5] if len(sys.argv) > 5 else ''
async def main():
    async with async_playwright() as p:
        b = await lanzar(p)
        pg = await b.new_page(viewport={'width': w, 'height': h})
        errores = []
        pg.on('console', lambda m: errores.append(f'[{m.type}] {m.text}') if m.type in ('error','warning') else None)
        pg.on('pageerror', lambda e: errores.append(f'[pageerror] {e}'))
        await pg.goto(f'{APP}#{hsh}')
        await pg.wait_for_timeout(espera)
        if extra:
            r = await pg.evaluate(extra)
            if r is not None: print('JS:', r)
            await pg.wait_for_timeout(int(sys.argv[6]) if len(sys.argv) > 6 else 800)
        nombre = sys.argv[7] if len(sys.argv) > 7 else str(RAIZ / 'capturas' / f'{hsh or "inicio"}-{w}.png')
        await pg.screenshot(path=nombre)
        print(nombre)
        for e in errores[:20]: print(e)
        await b.close()
asyncio.run(main())
