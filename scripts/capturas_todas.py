# Genera capturas limpias de todas las escenas (1920×1080) para el informe y el video.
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

RUTAS = [('inicio','01_portada'),('ej-p1-1','02_coulomb_P1-1'),('electrostatica','03_cargas_dipolo'),('ej-p1-3','04_gauss_esfera_P1-3'),
         ('ej-p1-4','05_gauss_cilindro_P1-4'),('ej-p1-2','06_precipitador_P1-2'),('magnetostatica','07_espira_biot_savart'),
         ('lorentz','08_lorentz_helice'),('ej-p2-1','09_nucleo_P2-1'),('ej-p2-2','10_electroiman_P2-2'),('ej-parcial','11_toroide_parcial'),
         ('induccion','12_iman_bobina'),('ej-p2-4','13_espira_RL_P2-4'),('ej-p2-3','14_poynting_P2-3'),('ej-p1-5','15_ondas_P1-5'),('tms','16_tms')]
async def main():
    (RAIZ / 'capturas').mkdir(exist_ok=True)
    async with async_playwright() as p:
        b = await lanzar(p)
        pg = await b.new_page(viewport={'width': 1920, 'height': 1080})
        await pg.goto(APP + '#inicio')
        await pg.wait_for_timeout(1500)
        for r, n in RUTAS:
            await pg.evaluate(f"location.hash = '{r}'")
            await pg.wait_for_timeout(3500)
            if r == 'induccion':
                await pg.evaluate("[...document.querySelectorAll('#panel .btn')].find(b=>b.textContent.includes('Soltar')).click()")
                await pg.wait_for_timeout(2600)
            if r == 'ej-p2-4':
                await pg.evaluate("[...document.querySelectorAll('#panel .btn')].find(b=>b.textContent.includes('Apagar')).click()")
                await pg.wait_for_timeout(4000)
            if r == 'ej-p2-3':
                await pg.wait_for_timeout(1000)
            await pg.screenshot(path=str(RAIZ / 'capturas' / f'{n}.png'))
            print(n)
        await b.close()
asyncio.run(main())
