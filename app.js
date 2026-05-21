// ============================================
// MAIN APP
// ============================================

import * as DB from './data.js';
import { fetchSpotifyMeta, spotifyEmbedUrl } from './spotify.js';
import {
  toast, ratingClass, fmtDate, esc, coverOrFallback,
  openModal, closeModal, showContextMenu, debounce,
  exportBackup, importBackup
} from './ui.js';

// ---- App state ----
let db          = DB.loadDB();
let currentView = 'all';      // 'all' | 'playlists' | playlistId | 'search'
let viewMode    = 'grid';     // 'grid' | 'list'
let sortBy      = 'dateAdded';
let sortDir     = 'desc';
let searchQuery = '';
let editingId   = null;       // song being edited
let fetchedMeta = null;       // result from Spotify fetch

// ---- DOM refs ----
const $main       = document.getElementById('main-content');
const $sidebar    = document.getElementById('sidebar-playlists');
const $search     = document.getElementById('search-input');
const $navAll     = document.getElementById('nav-all');
const $navPlaylists = document.getElementById('nav-playlists');

// ============================================
// RENDER HELPERS
// ============================================

function ratingBadge(r) {
  return `<span class="rating-badge ${ratingClass(r)}">${r.toFixed(1)}</span>`;
}

function songCard(s) {
  return `
  <div class="song-card" data-id="${esc(s.id)}" data-ctx>
    <div class="song-card-cover">
      ${s.cover
        ? `<img src="${esc(s.cover)}" alt="cover" loading="lazy" onerror="this.parentElement.innerHTML='<span class=no-cover>♪</span>'">`
        : '<div class="no-cover">♪</div>'}
      <div class="song-card-rating">${ratingBadge(s.rating)}</div>
    </div>
    <div class="song-card-body">
      <div class="song-card-title">${esc(s.title)}</div>
      <div class="song-card-artist text-mid">${esc(s.artist)}</div>
      <div class="song-card-meta">
        <span class="song-card-date text-muted">${fmtDate(s.dateAdded)}</span>
        <div class="song-card-actions">
          <button class="edit-btn" data-id="${esc(s.id)}" title="Editar">✎</button>
          <button class="del-btn"  data-id="${esc(s.id)}" title="Eliminar">✕</button>
        </div>
      </div>
    </div>
  </div>`;
}

function songListRow(s, idx) {
  return `
  <div class="song-list-row" data-id="${esc(s.id)}" data-ctx>
    <span class="num-label">${String(idx + 1).padStart(2,'0')}</span>
    <div class="song-thumb">
      ${s.cover
        ? `<img src="${esc(s.cover)}" alt="cover" loading="lazy" onerror="this.innerHTML='♪'">`
        : '♪'}
    </div>
    <div style="min-width:0">
      <div style="font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(s.title)}</div>
      <div style="font-size:11px;color:var(--text-mid)">${esc(s.album)}</div>
    </div>
    <div class="col-artist" style="font-size:12px;color:var(--text-mid);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(s.artist)}</div>
    <div>${ratingBadge(s.rating)}</div>
    <div style="font-size:11px;color:var(--text-muted)">${fmtDate(s.dateAdded)}</div>
    <div style="display:flex;gap:6px">
      <button class="edit-btn btn btn-ghost" style="padding:4px 8px;font-size:10px" data-id="${esc(s.id)}">Editar</button>
      <button class="del-btn"  style="font-size:12px;color:var(--text-muted);padding:4px" data-id="${esc(s.id)}">✕</button>
    </div>
  </div>`;
}

function playlistCard(p) {
  const songs = p.songIds.map(id => DB.getSong(db, id)).filter(Boolean);
  const covers = songs.slice(0,4).map(s => s.cover);
  const cells = Array(4).fill(null).map((_,i) =>
    covers[i]
      ? `<div class="mosaic-cell"><img src="${esc(covers[i])}" alt="" loading="lazy" onerror="this.innerHTML='♪'"></div>`
      : '<div class="mosaic-cell">♪</div>'
  ).join('');
  const avg = songs.length
    ? (songs.reduce((a,s)=>a+s.rating,0)/songs.length).toFixed(1)
    : '—';

  return `
  <div class="playlist-card" data-pid="${esc(p.id)}">
    <div class="playlist-card-mosaic">${cells}</div>
    <div class="playlist-card-name">${esc(p.name)}</div>
    <div class="playlist-card-meta">
      <span>${songs.length} canción${songs.length!==1?'es':''}</span>
      <span>Avg ${avg}</span>
    </div>
    ${p.description ? `<div style="font-size:11px;color:var(--text-muted)">${esc(p.description)}</div>` : ''}
  </div>`;
}

// ============================================
// VIEWS
// ============================================

function renderSongList(songs, title, subtitle = '') {
  const stats = DB.getStats(db);
  const sorted = DB.sortSongs(songs, sortBy, sortDir);

  $main.innerHTML = `
  <div class="page-header">
    <div>
      <h1 class="page-title">${title}</h1>
      ${subtitle ? `<p class="page-subtitle">${subtitle}</p>` : ''}
    </div>
    <div class="page-controls">
      <select class="sort-select" id="sort-select">
        <option value="dateAdded-desc" ${sortBy==='dateAdded'&&sortDir==='desc'?'selected':''}>Recientes primero</option>
        <option value="dateAdded-asc"  ${sortBy==='dateAdded'&&sortDir==='asc' ?'selected':''}>Antiguas primero</option>
        <option value="rating-desc"    ${sortBy==='rating'   &&sortDir==='desc'?'selected':''}>Mayor calificación</option>
        <option value="rating-asc"     ${sortBy==='rating'   &&sortDir==='asc' ?'selected':''}>Menor calificación</option>
        <option value="title-asc"      ${sortBy==='title'    &&sortDir==='asc' ?'selected':''}>Título A–Z</option>
        <option value="artist-asc"     ${sortBy==='artist'   &&sortDir==='asc' ?'selected':''}>Artista A–Z</option>
      </select>
      <div class="view-toggle">
        <button id="view-grid" class="${viewMode==='grid'?'active':''}" title="Cuadrícula">⊞</button>
        <button id="view-list" class="${viewMode==='list'?'active':''}" title="Lista">≡</button>
      </div>
      <button class="btn btn-primary" id="add-song-btn">+ Agregar</button>
    </div>
  </div>

  ${currentView==='all' ? `
  <div class="stats-bar">
    <div class="stat-item"><div class="stat-value">${stats.total}</div><div class="stat-label">Canciones</div></div>
    <div class="stat-item"><div class="stat-value">${stats.avgRating??'—'}</div><div class="stat-label">Calificación prom.</div></div>
    <div class="stat-item"><div class="stat-value" style="font-size:16px;padding-top:4px">${esc(stats.topArtist??'—')}</div><div class="stat-label">Artista top</div></div>
    ${stats.topRated ? `<div class="stat-item"><div class="stat-value" style="font-size:16px;padding-top:4px">${esc(stats.topRated.title)}</div><div class="stat-label">Mejor calificada</div></div>` : ''}
  </div>` : ''}

  ${sorted.length === 0 ? `
  <div class="empty-state">
    <div class="empty-icon">♪</div>
    <h3>Sin canciones aún</h3>
    <p>Pega un link de Spotify para empezar a reseñar.</p>
    <button class="btn btn-primary" id="add-song-btn-empty">+ Agregar canción</button>
  </div>` : viewMode === 'grid' ? `
  <div class="songs-grid" id="songs-container">
    ${sorted.map(s => songCard(s)).join('')}
  </div>` : `
  <div class="songs-list">
    <div class="songs-list-header">
      <span>#</span><span></span>
      <span>Título</span>
      <span class="col-artist">Artista</span>
      <span>Rating</span>
      <span>Fecha</span>
      <span></span>
    </div>
    <div id="songs-container">
      ${sorted.map((s,i) => songListRow(s,i)).join('')}
    </div>
  </div>`}
  `;
  bindSongListEvents();
}

function renderPlaylistsView() {
  const playlists = DB.getPlaylists(db);
  $main.innerHTML = `
  <div class="page-header">
    <div>
      <h1 class="page-title">Playlists</h1>
      <p class="page-subtitle">${playlists.length} colección${playlists.length!==1?'es':''}</p>
    </div>
    <div class="page-controls">
      <button class="btn btn-primary" id="add-playlist-btn">+ Nueva playlist</button>
    </div>
  </div>

  ${playlists.length === 0 ? `
  <div class="empty-state">
    <div class="empty-icon">♫</div>
    <h3>Sin playlists</h3>
    <p>Crea una colección para agrupar tus canciones favoritas.</p>
    <button class="btn btn-primary" id="add-playlist-btn-empty">+ Nueva playlist</button>
  </div>` : `
  <div class="songs-grid">
    ${playlists.map(p => playlistCard(p)).join('')}
  </div>`}
  `;
  document.getElementById('add-playlist-btn')?.addEventListener('click', openPlaylistModal);
  document.getElementById('add-playlist-btn-empty')?.addEventListener('click', openPlaylistModal);
  document.querySelectorAll('.playlist-card').forEach(el => {
    el.addEventListener('click', () => {
      currentView = el.dataset.pid;
      render();
    });
    el.addEventListener('contextmenu', e => {
      e.preventDefault();
      const pid = el.dataset.pid;
      showContextMenu([
        { icon: '✎', label: 'Editar playlist', action: () => openPlaylistModal(pid) },
        { icon: '✕', label: 'Eliminar playlist', danger: true, action: () => {
          if (confirm('¿Eliminar esta playlist?')) {
            DB.deletePlaylist(db, pid);
            toast('Playlist eliminada');
            render();
          }
        }}
      ], e.clientX, e.clientY);
    });
  });
}

function renderPlaylistDetail(pid) {
  const playlist = DB.getPlaylist(db, pid);
  if (!playlist) { currentView = 'all'; render(); return; }
  const songs = playlist.songIds.map(id => DB.getSong(db, id)).filter(Boolean);
  renderSongList(songs,
    playlist.name,
    `${songs.length} canción${songs.length!==1?'es':''}${playlist.description ? ' · '+playlist.description:''}`
  );
  // Add edit/delete playlist controls
  const controls = document.querySelector('.page-controls');
  if (controls) {
    const btn = document.createElement('button');
    btn.className = 'btn btn-ghost';
    btn.textContent = '⚙ Editar playlist';
    btn.onclick = () => openPlaylistModal(pid);
    controls.prepend(btn);
  }
}

function renderAll() {
  renderSongList(DB.getSongs(db), 'All Songs', `${db.songs.length} reseñas`);
}

function renderSearch() {
  const results = DB.searchSongs(db, searchQuery);
  renderSongList(results, `Búsqueda: "${searchQuery}"`, `${results.length} resultado${results.length!==1?'s':''}`);
}

function render() {
  updateSidebarActive();
  if (searchQuery)              renderSearch();
  else if (currentView==='all') renderAll();
  else if (currentView==='playlists') renderPlaylistsView();
  else                          renderPlaylistDetail(currentView);
}

// ============================================
// SIDEBAR
// ============================================

function renderSidebar() {
  const playlists = DB.getPlaylists(db);
  $sidebar.innerHTML = playlists.map(p => {
    const count = p.songIds.length;
    return `<div class="sidebar-playlist-item" data-pid="${esc(p.id)}">
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span>
      <span class="count">${count}</span>
    </div>`;
  }).join('') + `
  <div style="padding:12px 20px">
    <button class="btn btn-ghost" style="width:100%;justify-content:center;font-size:11px" id="sidebar-new-playlist">+ Playlist</button>
  </div>`;

  document.querySelectorAll('.sidebar-playlist-item').forEach(el => {
    el.addEventListener('click', () => {
      currentView = el.dataset.pid;
      render();
    });
  });
  document.getElementById('sidebar-new-playlist')?.addEventListener('click', openPlaylistModal);
}

function updateSidebarActive() {
  document.querySelectorAll('.sidebar-nav a, .sidebar-nav button, .sidebar-playlist-item').forEach(el => {
    el.classList.remove('active');
  });
  if (currentView === 'all') $navAll?.classList.add('active');
  else if (currentView === 'playlists') $navPlaylists?.classList.add('active');
  else document.querySelector(`.sidebar-playlist-item[data-pid="${currentView}"]`)?.classList.add('active');
}

// ============================================
// SONG MODAL
// ============================================

function openSongModal(songId = null) {
  editingId   = songId;
  fetchedMeta = null;
  const song  = songId ? DB.getSong(db, songId) : null;

  document.getElementById('modal-song-title').textContent = song ? 'Editar canción' : 'Nueva reseña';
  document.getElementById('song-spotify-url').value = song?.spotifyUrl ?? '';
  document.getElementById('song-title').value        = song?.title     ?? '';
  document.getElementById('song-artist').value       = song?.artist    ?? '';
  document.getElementById('song-album').value        = song?.album     ?? '';
  document.getElementById('song-cover').value        = song?.cover     ?? '';
  document.getElementById('song-rating').value       = song?.rating    ?? 5;
  document.getElementById('song-rating-display').textContent = (song?.rating ?? 5).toFixed(1);
  document.getElementById('song-review').value       = song?.review    ?? '';
  document.getElementById('song-tags').value         = song?.tags?.join(', ') ?? '';

  // Populate playlist checkboxes
  const plContainer = document.getElementById('song-playlists');
  plContainer.innerHTML = DB.getPlaylists(db).map(p => `
    <label style="display:flex;align-items:center;gap:8px;font-size:12px;cursor:pointer;margin-bottom:6px">
      <input type="checkbox" value="${esc(p.id)}" ${song?.playlists?.includes(p.id)?'checked':''}
        style="width:14px;height:14px;accent-color:var(--accent)">
      ${esc(p.name)}
    </label>
  `).join('') || '<span style="font-size:11px;color:var(--text-muted)">No hay playlists — créalas en la sección Playlists.</span>';

  // Preview
  updateSongPreview(song);
  openModal('modal-song');
}

function updateSongPreview(data) {
  const prev = document.getElementById('song-preview');
  if (!data?.title) { prev.innerHTML = ''; return; }
  prev.innerHTML = `
  <div class="song-preview">
    ${data.cover ? `<img src="${esc(data.cover)}" alt="cover" onerror="this.style.display='none'">` : ''}
    <div class="song-preview-info">
      <div class="song-preview-title">${esc(data.title)}</div>
      <div class="song-preview-artist">${esc(data.artist)}</div>
      ${data.spotifyId ? `<div class="spotify-badge" style="margin-top:4px"><span class="spotify-dot"></span>Spotify</div>` : ''}
    </div>
  </div>`;
}

async function handleFetch() {
  const url = document.getElementById('song-spotify-url').value.trim();
  if (!url) return;
  const btn = document.getElementById('fetch-btn');
  btn.disabled = true;
  btn.textContent = '…';
  try {
    fetchedMeta = await fetchSpotifyMeta(url);
    document.getElementById('song-title').value  = fetchedMeta.title;
    document.getElementById('song-artist').value = fetchedMeta.artist;
    document.getElementById('song-album').value  = fetchedMeta.album;
    document.getElementById('song-cover').value  = fetchedMeta.cover;
    updateSongPreview(fetchedMeta);
    toast('Metadatos obtenidos de Spotify ✓');
  } catch (e) {
    toast('Error: ' + e.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Obtener';
  }
}

function saveSongModal() {
  const title  = document.getElementById('song-title').value.trim();
  const artist = document.getElementById('song-artist').value.trim();
  if (!title) { toast('El título es obligatorio'); return; }

  const playlists = [...document.querySelectorAll('#song-playlists input:checked')].map(el => el.value);
  const tags      = document.getElementById('song-tags').value
    .split(',').map(t=>t.trim()).filter(Boolean);

  const data = {
    title,
    artist,
    album:      document.getElementById('song-album').value.trim(),
    cover:      document.getElementById('song-cover').value.trim(),
    spotifyUrl: document.getElementById('song-spotify-url').value.trim(),
    spotifyId:  fetchedMeta?.spotifyId ?? (editingId ? DB.getSong(db,editingId)?.spotifyId : '') ?? '',
    rating:     parseFloat(document.getElementById('song-rating').value),
    review:     document.getElementById('song-review').value.trim(),
    tags,
    playlists,
  };

  if (editingId) {
    DB.updateSong(db, editingId, data);
    // Sync playlists
    DB.getPlaylists(db).forEach(p => {
      if (playlists.includes(p.id)) DB.addSongToPlaylist(db, p.id, editingId);
      else DB.removeSongFromPlaylist(db, p.id, editingId);
    });
    toast('Canción actualizada ✓');
  } else {
    const song = DB.addSong(db, data);
    playlists.forEach(pid => DB.addSongToPlaylist(db, pid, song.id));
    toast('Canción agregada ✓');
  }

  closeModal('modal-song');
  renderSidebar();
  render();
}

// ============================================
// SONG DETAIL VIEW (in-place)
// ============================================

function openSongDetail(songId) {
  const s = DB.getSong(db, songId);
  if (!s) return;

  document.getElementById('detail-cover').innerHTML =
    s.cover
      ? `<img src="${esc(s.cover)}" alt="cover" onerror="this.parentElement.innerHTML='<div class=no-cover>♪</div>'">`
      : '<div class="no-cover">♪</div>';
  document.getElementById('detail-title').textContent    = s.title;
  document.getElementById('detail-artist').textContent   = s.artist;
  document.getElementById('detail-album').textContent    = s.album;
  document.getElementById('detail-rating').textContent   = s.rating.toFixed(1);
  document.getElementById('detail-review').textContent   = s.review || '(Sin reseña)';
  document.getElementById('detail-date').textContent     = fmtDate(s.dateAdded);
  document.getElementById('detail-edit').dataset.id      = s.id;
  document.getElementById('detail-delete').dataset.id    = s.id;

  // Tags
  const tagsEl = document.getElementById('detail-tags');
  tagsEl.innerHTML = s.tags.length
    ? s.tags.map(t=>`<span class="tag">${esc(t)}</span>`).join('')
    : '';

  // Spotify embed
  const embedEl = document.getElementById('detail-embed');
  if (s.spotifyId) {
    embedEl.innerHTML = `<iframe style="border-radius:4px" src="${esc(spotifyEmbedUrl(s.spotifyId))}"
      width="100%" height="80" frameborder="0" allowfullscreen=""
      allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>`;
  } else if (s.spotifyUrl) {
    embedEl.innerHTML = `<a href="${esc(s.spotifyUrl)}" target="_blank" class="btn btn-ghost" style="font-size:11px">
      <span class="spotify-dot"></span>Abrir en Spotify ↗
    </a>`;
  } else {
    embedEl.innerHTML = '';
  }

  // Rating color
  document.getElementById('detail-rating').style.color = s.rating>=8
    ? 'var(--rating-high)' : s.rating>=5 ? 'var(--rating-mid)' : 'var(--rating-low)';

  openModal('modal-detail');
}

// ============================================
// PLAYLIST MODAL
// ============================================

function openPlaylistModal(pidOrEvent) {
  const pid = typeof pidOrEvent === 'string' ? pidOrEvent : null;
  const p   = pid ? DB.getPlaylist(db, pid) : null;
  document.getElementById('modal-playlist-title').textContent = p ? 'Editar playlist' : 'Nueva playlist';
  document.getElementById('pl-name').value        = p?.name        ?? '';
  document.getElementById('pl-description').value = p?.description ?? '';
  document.getElementById('pl-save-btn').dataset.pid = pid ?? '';
  openModal('modal-playlist');
}

function savePlaylistModal() {
  const name = document.getElementById('pl-name').value.trim();
  if (!name) { toast('El nombre es obligatorio'); return; }
  const pid  = document.getElementById('pl-save-btn').dataset.pid;
  const data = {
    name,
    description: document.getElementById('pl-description').value.trim(),
  };
  if (pid) {
    DB.updatePlaylist(db, pid, data);
    toast('Playlist actualizada ✓');
  } else {
    DB.addPlaylist(db, data);
    toast('Playlist creada ✓');
  }
  closeModal('modal-playlist');
  renderSidebar();
  render();
}

// ============================================
// EVENT BINDING
// ============================================

function bindSongListEvents() {
  // Card / row click → detail
  document.querySelectorAll('[data-id][data-ctx]').forEach(el => {
    el.addEventListener('click', e => {
      if (e.target.closest('.edit-btn') || e.target.closest('.del-btn')) return;
      openSongDetail(el.dataset.id);
    });
    el.addEventListener('contextmenu', e => {
      e.preventDefault();
      const id = el.dataset.id;
      const playlists = DB.getPlaylists(db).map(p => ({
        icon: '♫',
        label: `Agregar a: ${p.name}`,
        action: () => { DB.addSongToPlaylist(db, p.id, id); renderSidebar(); toast('Agregado ✓'); }
      }));
      showContextMenu([
        { icon: '👁', label: 'Ver detalle',   action: () => openSongDetail(id) },
        { icon: '✎',  label: 'Editar',         action: () => openSongModal(id) },
        'divider',
        ...playlists,
        ...(playlists.length ? ['divider'] : []),
        { icon: '✕',  label: 'Eliminar', danger: true, action: () => {
          if (confirm('¿Eliminar esta canción?')) {
            DB.deleteSong(db, id); renderSidebar(); render(); toast('Eliminada');
          }
        }}
      ], e.clientX, e.clientY);
    });
  });

  document.querySelectorAll('.edit-btn').forEach(btn => {
    btn.addEventListener('click', e => { e.stopPropagation(); openSongModal(btn.dataset.id); });
  });
  document.querySelectorAll('.del-btn').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      if (confirm('¿Eliminar esta canción?')) {
        DB.deleteSong(db, btn.dataset.id);
        renderSidebar(); render(); toast('Eliminada');
      }
    });
  });

  document.getElementById('add-song-btn')?.addEventListener('click', () => openSongModal());
  document.getElementById('add-song-btn-empty')?.addEventListener('click', () => openSongModal());

  document.getElementById('sort-select')?.addEventListener('change', e => {
    const [s, d] = e.target.value.split('-');
    sortBy = s; sortDir = d;
    render();
  });

  document.getElementById('view-grid')?.addEventListener('click', () => { viewMode='grid'; render(); });
  document.getElementById('view-list')?.addEventListener('click', () => { viewMode='list'; render(); });
}

// ============================================
// INIT
// ============================================

function init() {
  // Navigation
  $navAll?.addEventListener('click', () => { currentView='all'; searchQuery=''; $search.value=''; render(); });
  $navPlaylists?.addEventListener('click', () => { currentView='playlists'; searchQuery=''; $search.value=''; render(); });

  // Search
  $search?.addEventListener('input', debounce(e => {
    searchQuery = e.target.value.trim();
    if (searchQuery) currentView = 'search';
    else currentView = 'all';
    render();
  }, 250));

  // Song modal events
  document.getElementById('fetch-btn')?.addEventListener('click', handleFetch);
  document.getElementById('song-spotify-url')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') handleFetch();
  });
  document.getElementById('song-rating')?.addEventListener('input', e => {
    document.getElementById('song-rating-display').textContent = parseFloat(e.target.value).toFixed(1);
  });
  document.getElementById('song-save-btn')?.addEventListener('click', saveSongModal);
  document.getElementById('song-cover')?.addEventListener('input', e => {
    updateSongPreview({
      title:  document.getElementById('song-title').value,
      artist: document.getElementById('song-artist').value,
      cover:  e.target.value,
    });
  });

  // Playlist modal
  document.getElementById('pl-save-btn')?.addEventListener('click', savePlaylistModal);

  // Detail modal actions
  document.getElementById('detail-edit')?.addEventListener('click', e => {
    closeModal('modal-detail');
    openSongModal(e.currentTarget.dataset.id);
  });
  document.getElementById('detail-delete')?.addEventListener('click', e => {
    if (confirm('¿Eliminar esta canción?')) {
      DB.deleteSong(db, e.currentTarget.dataset.id);
      closeModal('modal-detail');
      renderSidebar(); render(); toast('Eliminada');
    }
  });

  // Close modals on overlay click
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('click', e => {
      if (e.target === overlay) overlay.classList.remove('open');
    });
  });

  // Keyboard: Escape
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.querySelectorAll('.modal-overlay.open').forEach(m => m.classList.remove('open'));
  });

  // Export / Import
  document.getElementById('export-btn')?.addEventListener('click', () => exportBackup(db));
  document.getElementById('import-btn')?.addEventListener('click', () => {
    importBackup(db, DB.saveDB, () => { db = DB.loadDB(); renderSidebar(); render(); });
  });

  // Initial render
  renderSidebar();
  render();
}

document.addEventListener('DOMContentLoaded', init);
