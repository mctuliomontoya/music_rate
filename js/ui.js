// ============================================
// UI UTILITIES
// ============================================

// ---- Toast notifications ----
export function toast(message, duration = 3000) {
  let container = document.getElementById('toast-container');
  if (!container) {
    container = document.createElement('div');
    container.id = 'toast-container';
    document.body.appendChild(container);
  }
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transition = 'opacity 0.3s';
    setTimeout(() => el.remove(), 300);
  }, duration);
}

// ---- Rating helpers ----
export function ratingClass(r) {
  if (r >= 8) return 'rating-high';
  if (r >= 5) return 'rating-mid';
  return 'rating-low';
}

export function ratingColor(r) {
  if (r >= 8) return 'var(--rating-high)';
  if (r >= 5) return 'var(--rating-mid)';
  return 'var(--rating-low)';
}

// ---- Format date ----
export function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('es-MX', { year: 'numeric', month: 'short', day: 'numeric' });
}

// ---- Truncate ----
export function trunc(str, n = 40) {
  if (!str || str.length <= n) return str ?? '';
  return str.slice(0, n - 1) + '…';
}

// ---- Escape HTML ----
export function esc(str) {
  return (str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ---- Open / close modal ----
export function openModal(id) {
  document.getElementById(id)?.classList.add('open');
}
export function closeModal(id) {
  document.getElementById(id)?.classList.remove('open');
}

// ---- Context menu ----
let activeMenu = null;
export function showContextMenu(items, x, y) {
  closeContextMenu();
  const menu = document.createElement('div');
  menu.className = 'context-menu';
  menu.style.left = x + 'px';
  menu.style.top  = y + 'px';

  items.forEach(item => {
    if (item === 'divider') {
      const d = document.createElement('div');
      d.className = 'context-menu-divider';
      menu.appendChild(d);
      return;
    }
    const el = document.createElement('div');
    el.className = 'context-menu-item' + (item.danger ? ' danger' : '');
    el.innerHTML = `<span>${item.icon ?? ''}</span><span>${esc(item.label)}</span>`;
    el.addEventListener('click', () => { item.action?.(); closeContextMenu(); });
    menu.appendChild(el);
  });

  document.body.appendChild(menu);
  activeMenu = menu;

  // Adjust if off-screen
  const rect = menu.getBoundingClientRect();
  if (rect.right > window.innerWidth)  menu.style.left = (x - rect.width) + 'px';
  if (rect.bottom > window.innerHeight) menu.style.top = (y - rect.height) + 'px';
}

export function closeContextMenu() {
  activeMenu?.remove();
  activeMenu = null;
}

document.addEventListener('click', closeContextMenu);
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeContextMenu(); });

// ---- Cover image fallback ----
export function coverOrFallback(cover) {
  if (cover) return `<img src="${esc(cover)}" alt="cover" loading="lazy" onerror="this.parentElement.innerHTML='<span>♪</span>'">`;
  return '<span>♪</span>';
}

// ---- Debounce ----
export function debounce(fn, ms = 300) {
  let t;
  return (...args) => { clearTimeout(t); t = setTimeout(() => fn(...args), ms); };
}

// ---- Export / Import JSON backup ----
export function exportBackup(db) {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `musiclog-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export function importBackup(db, saveDB, onDone) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json';
  input.onchange = async () => {
    const file = input.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = JSON.parse(text);
      if (!imported.songs || !imported.playlists) throw new Error('Formato inválido');
      db.songs     = imported.songs;
      db.playlists = imported.playlists;
      saveDB(db);
      toast('Backup importado correctamente ✓');
      onDone?.();
    } catch (e) {
      toast('Error al importar: ' + e.message);
    }
  };
  input.click();
}
