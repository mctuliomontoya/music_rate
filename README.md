# MusicLog 🎵

Una app personal para reseñar música con estilo.

## Características

- 🎵 **Importar desde Spotify** — pega el link de cualquier canción y obtiene nombre, artista y portada automáticamente
- ⭐ **Calificación 1–10** con decimales
- 📝 **Reseña libre** y tags personalizados
- 🎧 **Embed de Spotify** para escuchar directamente desde la app
- 📂 **Playlists / colecciones** — agrupa tus canciones como quieras
- 🔍 Búsqueda por título, artista, álbum, reseña o tags
- 📊 Estadísticas: promedio de ratings, artista favorito, etc.
- 💾 **Todo guardado localmente** en tu navegador (localStorage)
- 📤 **Backup JSON** — exporta e importa tu colección fácilmente

## Uso local

Como es HTML puro con módulos JS, necesitas un servidor local (los módulos ES no funcionan con `file://`):

### Opción 1 — VS Code Live Server
Instala la extensión **Live Server**, abre la carpeta y haz clic en "Go Live".

### Opción 2 — Python
```bash
cd music-review
python3 -m http.server 8080
# Abre http://localhost:8080
```

### Opción 3 — Node
```bash
npx serve music-review
```

## Subir a GitHub Pages

1. Crea un repositorio en GitHub (puede ser privado si prefieres)
2. Sube todos los archivos:
   ```bash
   git init
   git add .
   git commit -m "Initial commit"
   git branch -M main
   git remote add origin https://github.com/TU_USUARIO/TU_REPO.git
   git push -u origin main
   ```
3. En GitHub → **Settings → Pages → Source → Deploy from branch → main / root**
4. Tu app estará en `https://TU_USUARIO.github.io/TU_REPO/`

> **Nota:** Los datos se guardan en `localStorage` del navegador. Si usas GitHub Pages desde distintos dispositivos, usa el botón **Export / Import** para hacer backup y transferir tu colección.

## Estructura de archivos

```
music-review/
├── index.html          ← app principal
├── css/
│   ├── variables.css   ← 🎨 EDITA AQUÍ para cambiar colores/fuentes
│   ├── base.css        ← reset, utilidades, botones, modales
│   ├── layout.css      ← header, sidebar, grid
│   └── components.css  ← tarjetas, sliders, player, etc.
├── js/
│   ├── data.js         ← modelo de datos y localStorage
│   ├── spotify.js      ← fetch de metadatos de Spotify
│   ├── ui.js           ← utilidades de UI (toast, menú contextual…)
│   └── app.js          ← lógica principal y vistas
└── README.md
```

## Personalización rápida

Abre `css/variables.css` y edita las variables al inicio:

```css
--accent: #c8f135;      /* color principal (el verde lima) */
--bg:     #0a0a08;      /* fondo */
--font-display: 'IM Fell English', Georgia, serif;
```

Algunos temas alternativos listos para copiar:

**Azul oscuro:**
```css
--accent: #4fc3f7;
--bg:     #080c12;
--bg-panel: #0d1117;
```

**Rojo oscuro:**
```css
--accent: #ff4757;
--bg:     #0d0808;
--bg-panel: #130f0f;
```

**Dorado:**
```css
--accent: #ffd700;
--bg:     #0c0c08;
--bg-panel: #111108;
```
