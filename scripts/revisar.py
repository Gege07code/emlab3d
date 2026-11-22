# Revisa todas las escenas en el navegador y reporta errores de consola y de KaTeX.
# Requiere: pip install playwright && playwright install chromium; antes, npm run build.
# Recorre todas las escenas y ejercicios y reporta errores de consola.
import asyncio
from playwright.async_api import async_playwright
import os
from pathlib import Path
RAIZ = Path(__file__).resolve().parent.parent
APP = (RAIZ / 'dist' / 'index.html').as_uri()
CHROME = os.environ.get('CHROME')  # opcional: ruta a Chrome; si no, usa el Chromium de Playwright
def lanzar(p):
    args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
    return p.chromium.launch(executable_path=CHROME, args=args) if CHROME else p.chromium.launch(args=args)

RUTAS = ['inicio','electrostatica','gauss','precipitador','magnetostatica','lorentz','circuitos','induccion','poynting','ondas','tms',
         'ej-p1-1','ej-p1-2','ej-p1-3','ej-p1-4','ej-p1-5','ej-p2-1','ej-p2-2','ej-p2-3','ej-p2-4','ej-parcial']
async def main():
    async with async_playwright() as p:
        b = await lanzar(p)
        pg = await b.new_page(viewport={'width': 1280, 'height': 800})
        errores = []
        pg.on('console', lambda m: errores.append(m.text) if m.type == 'error' else None)
        pg.on('pageerror', lambda e: errores.append(str(e)))
        await pg.goto(APP + '#inicio')
        await pg.wait_for_timeout(1500)
        for r in RUTAS:
            errores.clear()
            await pg.evaluate(f"location.hash = '{r}'")
            await pg.wait_for_timeout(1800)
            fps = await pg.evaluate("Math.round(window.emlab.fps)")
            katex = await pg.evaluate("document.querySelectorAll('#panel .katex-error').length")
            print(f'{r:16s} fps~{fps:3d} katexErr={katex} errores={len(errores)}', errores[:3])
        # recorrer los modos internos
        for r, sel in [('magnetostatica', ['hilo','doshilos','solenoide','helmholtz','antihelmholtz']), ('lorentz', ['selector','deriva','botella']), ('ondas', None)]:
            if not sel: continue
            await pg.evaluate(f"location.hash = '{r}'"); await pg.wait_for_timeout(1200)
            for v in sel:
                errores.clear()
                await pg.evaluate(f"(()=>{{const s=document.querySelector('#panel select'); s.value='{v}'; s.dispatchEvent(new Event('change'));}})()")
                await pg.wait_for_timeout(1500)
                katex = await pg.evaluate("document.querySelectorAll('#panel .katex-error').length")
                print(f'  {r}/{v:14s} katexErr={katex} errores={len(errores)}', errores[:3])
        await b.close()
asyncio.run(main())
