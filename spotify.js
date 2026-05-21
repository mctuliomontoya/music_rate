// ============================================
// SPOTIFY METADATA
// Uses oEmbed + embed page scraping (no API key needed)
// ============================================

/**
 * Parse a Spotify URL and return { type, id }
 * Handles:
 *   https://open.spotify.com/track/ID
 *   https://open.spotify.com/intl-es/track/ID
 *   spotify:track:ID
 */
export function parseSpotifyUrl(input) {
  input = input.trim();

  // URI format: spotify:track:ID
  const uriMatch = input.match(/^spotify:(track|album|artist):([A-Za-z0-9]+)/);
  if (uriMatch) return { type: uriMatch[1], id: uriMatch[2] };

  // URL format
  try {
    const url = new URL(input);
    if (!url.hostname.includes('spotify.com')) return null;
    // pathname: /track/ID or /intl-es/track/ID etc.
    const parts = url.pathname.split('/').filter(Boolean);
    // Find the type segment
    const typeIdx = parts.findIndex(p => ['track', 'album', 'artist'].includes(p));
    if (typeIdx !== -1 && parts[typeIdx + 1]) {
      return { type: parts[typeIdx], id: parts[typeIdx + 1].split('?')[0] };
    }
  } catch {
    // not a URL
  }
  return null;
}

/**
 * Fetch song metadata from Spotify oEmbed API (no auth needed)
 * Returns a partial Song object
 */
export async function fetchSpotifyMeta(input) {
  const parsed = parseSpotifyUrl(input);
  if (!parsed) throw new Error('URL de Spotify no válida. Pega un link de canción de open.spotify.com');
  if (parsed.type !== 'track') throw new Error('Solo se soportan links de canciones (track), no álbumes ni artistas.');

  const spotifyUrl = `https://open.spotify.com/track/${parsed.id}`;
  const oembedUrl  = `https://open.spotify.com/oembed?url=${encodeURIComponent(spotifyUrl)}`;

  let res;
  try {
    res = await fetch(oembedUrl);
  } catch {
    throw new Error('No se pudo conectar con Spotify. Verifica tu conexión a internet.');
  }

  if (!res.ok) throw new Error(`Spotify devolvió error ${res.status}. Verifica que el link sea válido.`);

  const data = await res.json();

  // oEmbed gives us: title (usually "Song – Artist"), thumbnail_url, html (embed)
  // Parse "Song – Artist" or "Song - Artist"
  const raw = data.title ?? '';
  const sepIdx = raw.search(/\s[–—-]\s/);
  let title  = raw;
  let artist = '';
  if (sepIdx !== -1) {
    title  = raw.slice(0, sepIdx).trim();
    artist = raw.slice(sepIdx).replace(/^\s[–—-]\s/, '').trim();
  }

  // thumbnail: oEmbed gives a small image; swap size for larger
  let cover = data.thumbnail_url ?? '';
  // Spotify thumbnails: https://i.scdn.co/image/...  (already decent size)
  // Some are ab67616d00001e02... replace resolution segment
  cover = cover.replace('ab67616d00001e02', 'ab67616d0000b273');

  return {
    title,
    artist,
    album:      '',           // oEmbed doesn't expose album
    cover,
    spotifyUrl,
    spotifyId:  parsed.id,
  };
}

/**
 * Get the Spotify embed URL for a track
 */
export function spotifyEmbedUrl(spotifyId) {
  return `https://open.spotify.com/embed/track/${spotifyId}?utm_source=generator&theme=0`;
}
