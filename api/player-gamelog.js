import { fetchPlayerGamelog } from './_espn.js';

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 's-maxage=300, stale-while-revalidate=600');

  const espnId = String(req.query?.espnId || '').trim();
  if (!/^\d+$/.test(espnId)) {
    res.status(400).json({ error: 'Invalid or missing numeric espnId query parameter.' });
    return;
  }

  try {
    const games = await fetchPlayerGamelog(espnId, { timeoutMs: 7000, limit: 20 });
    res.status(200).json({
      espnId,
      updatedAt: new Date().toISOString(),
      count: games.length,
      games
    });
  } catch (err) {
    res.status(502).json({
      espnId,
      error: err.message || 'Failed to load player gamelog from ESPN.',
      count: 0,
      games: []
    });
  }
}
