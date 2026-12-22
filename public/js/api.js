const gamelogCache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000;

export async function fetchNbaData(dateStr = '') {
  const qs = dateStr && /^\d{8}$/.test(dateStr) ? `?date=${dateStr}` : '';
  const response = await fetch(`/api/nba-data${qs}`, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`Live NBA API returned HTTP ${response.status}`);
  }
  return response.json();
}

export async function fetchPlayerGamelog(espnId) {
  const key = String(espnId || '').trim();
  if (!/^\d+$/.test(key)) return [];

  const cached = gamelogCache.get(key);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.games;
  }

  const response = await fetch(`/api/player-gamelog?espnId=${key}`, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  const payload = await response.json();
  const games = Array.isArray(payload.games) ? payload.games : [];
  gamelogCache.set(key, { ts: Date.now(), games });
  return games;
}
