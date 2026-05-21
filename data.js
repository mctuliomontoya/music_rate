// ============================================
// DATA LAYER — localStorage persistence
// ============================================

const DB_KEY = 'musiclog_v1';

// ---- Default data structure ----
const DEFAULT_DB = {
  songs:     [],   // Song[]
  playlists: [],   // Playlist[]
  settings:  { defaultView: 'grid', sortBy: 'dateAdded', sortDir: 'desc' }
};

// ---- Load / Save ----
export function loadDB() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) return structuredClone(DEFAULT_DB);
    return { ...DEFAULT_DB, ...JSON.parse(raw) };
  } catch {
    return structuredClone(DEFAULT_DB);
  }
}

export function saveDB(db) {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

// ---- Generate ID ----
export function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

// ============================================
// SONGS
// ============================================

/**
 * @typedef {Object} Song
 * @property {string}   id
 * @property {string}   title
 * @property {string}   artist
 * @property {string}   album
 * @property {string}   cover         — URL or empty string
 * @property {string}   spotifyUrl    — original link
 * @property {string}   spotifyId     — track ID
 * @property {number}   rating        — 1.0–10.0
 * @property {string}   review
 * @property {string[]} tags
 * @property {string[]} playlists     — playlist IDs
 * @property {string}   dateAdded     — ISO string
 * @property {string}   dateReviewed  — ISO string
 */

export function getSongs(db) {
  return db.songs;
}

export function getSong(db, id) {
  return db.songs.find(s => s.id === id) ?? null;
}

export function addSong(db, data) {
  const song = {
    id:           genId(),
    title:        data.title        ?? 'Unknown Title',
    artist:       data.artist       ?? 'Unknown Artist',
    album:        data.album        ?? '',
    cover:        data.cover        ?? '',
    spotifyUrl:   data.spotifyUrl   ?? '',
    spotifyId:    data.spotifyId    ?? '',
    rating:       data.rating       ?? 5.0,
    review:       data.review       ?? '',
    tags:         data.tags         ?? [],
    playlists:    data.playlists    ?? [],
    dateAdded:    new Date().toISOString(),
    dateReviewed: new Date().toISOString(),
  };
  db.songs.unshift(song);
  saveDB(db);
  return song;
}

export function updateSong(db, id, data) {
  const idx = db.songs.findIndex(s => s.id === id);
  if (idx === -1) return null;
  db.songs[idx] = { ...db.songs[idx], ...data, dateReviewed: new Date().toISOString() };
  saveDB(db);
  return db.songs[idx];
}

export function deleteSong(db, id) {
  db.songs = db.songs.filter(s => s.id !== id);
  // Remove from playlists
  db.playlists.forEach(p => {
    p.songIds = p.songIds.filter(sid => sid !== id);
  });
  saveDB(db);
}

export function searchSongs(db, query) {
  const q = query.toLowerCase();
  return db.songs.filter(s =>
    s.title.toLowerCase().includes(q)  ||
    s.artist.toLowerCase().includes(q) ||
    s.album.toLowerCase().includes(q)  ||
    s.review.toLowerCase().includes(q) ||
    s.tags.some(t => t.toLowerCase().includes(q))
  );
}

export function sortSongs(songs, sortBy = 'dateAdded', dir = 'desc') {
  const mul = dir === 'desc' ? -1 : 1;
  return [...songs].sort((a, b) => {
    switch (sortBy) {
      case 'rating':    return mul * (a.rating - b.rating);
      case 'title':     return mul * a.title.localeCompare(b.title);
      case 'artist':    return mul * a.artist.localeCompare(b.artist);
      case 'dateAdded': return mul * (new Date(a.dateAdded) - new Date(b.dateAdded));
      default:          return 0;
    }
  });
}

// ============================================
// PLAYLISTS
// ============================================

/**
 * @typedef {Object} Playlist
 * @property {string}   id
 * @property {string}   name
 * @property {string}   description
 * @property {string[]} songIds
 * @property {string}   color     — accent hex override (optional)
 * @property {string}   createdAt
 */

export function getPlaylists(db) {
  return db.playlists;
}

export function getPlaylist(db, id) {
  return db.playlists.find(p => p.id === id) ?? null;
}

export function addPlaylist(db, data) {
  const playlist = {
    id:          genId(),
    name:        data.name        ?? 'New Playlist',
    description: data.description ?? '',
    songIds:     data.songIds     ?? [],
    color:       data.color       ?? '',
    createdAt:   new Date().toISOString(),
  };
  db.playlists.push(playlist);
  saveDB(db);
  return playlist;
}

export function updatePlaylist(db, id, data) {
  const idx = db.playlists.findIndex(p => p.id === id);
  if (idx === -1) return null;
  db.playlists[idx] = { ...db.playlists[idx], ...data };
  saveDB(db);
  return db.playlists[idx];
}

export function deletePlaylist(db, id) {
  db.playlists = db.playlists.filter(p => p.id !== id);
  // Remove playlist ref from songs
  db.songs.forEach(s => {
    s.playlists = s.playlists.filter(pid => pid !== id);
  });
  saveDB(db);
}

export function addSongToPlaylist(db, playlistId, songId) {
  const p = getPlaylist(db, playlistId);
  if (!p || p.songIds.includes(songId)) return;
  p.songIds.push(songId);
  const s = getSong(db, songId);
  if (s && !s.playlists.includes(playlistId)) s.playlists.push(playlistId);
  saveDB(db);
}

export function removeSongFromPlaylist(db, playlistId, songId) {
  const p = getPlaylist(db, playlistId);
  if (!p) return;
  p.songIds = p.songIds.filter(id => id !== songId);
  const s = getSong(db, songId);
  if (s) s.playlists = s.playlists.filter(id => id !== playlistId);
  saveDB(db);
}

// ============================================
// STATS
// ============================================

export function getStats(db) {
  const songs = db.songs;
  const n = songs.length;
  if (n === 0) return { total: 0, avgRating: null, topArtist: null, topRated: null };

  const avgRating = +(songs.reduce((s, x) => s + x.rating, 0) / n).toFixed(1);

  const artistCount = {};
  songs.forEach(s => { artistCount[s.artist] = (artistCount[s.artist] ?? 0) + 1; });
  const topArtist = Object.entries(artistCount).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const topRated = [...songs].sort((a, b) => b.rating - a.rating)[0] ?? null;

  return { total: n, avgRating, topArtist, topRated };
}
