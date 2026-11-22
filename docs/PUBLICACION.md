# Publicación: acceso público desde internet

La app se publica gratis en **GitHub Pages**. Cada vez que se sube un cambio a la rama `main`, GitHub corre las pruebas, compila y actualiza la página sola (`.github/workflows/publicar.yml`; ver el paso 0).

## Pasos (una sola vez, con la cuenta de GitHub de George)

0. Mover el flujo de publicación a su lugar. Está guardado como `docs/publicar.yml` porque las herramientas remotas no pueden escribir en `.github/`; Claude Code sí puede:
   ```bash
   mkdir -p .github/workflows && mv docs/publicar.yml .github/workflows/publicar.yml
   ```
1. Crear en GitHub un repositorio **público** llamado `emlab3d`, vacío, sin README.
2. Desde `03_Simulador/emlab3d`:
   ```bash
   git init -b main
   git add .
   git commit -m "EMLab 3D: borrador v1"
   git remote add origin https://github.com/Gege07code/emlab3d.git
   git push -u origin main
   ```
3. En GitHub, ir a **Settings → Pages → Build and deployment → Source: GitHub Actions**.
4. En la pestaña **Actions** esperar a que el flujo «Publicar en GitHub Pages» termine en verde (unos 2 minutos).
5. El link queda como **`https://gege07code.github.io/emlab3d/`**.

> Claude Code puede hacer los pasos 2 a 4 desde la app de escritorio, con la sesión de GitHub de George iniciada.

## Código QR

Con el link definitivo se genera el QR para el informe y la defensa:

```bash
npx qrcode -o ../../06_Defensa/qr_emlab3d.png -w 800 "https://gege07code.github.io/emlab3d/"
```

Agregar el mismo QR a la portada de la app (sección `creditos` de `src/main.js`).

## Alternativas

- **Link de Claude:** el borrador ya está publicado como artefacto privado en claude.ai. George puede hacerlo público desde el botón *Compartir* de esa página. Sirve de respaldo inmediato.
- **Sin internet:** `dist/index.html` (o `03_Simulador/borrador_v1/EMLab3D.html`) se abre con doble clic. Conviene llevarlo en una memoria USB para la defensa.
