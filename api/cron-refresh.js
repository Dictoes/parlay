export default async function handler(req, res) {
  const protocol = req.headers['x-forwarded-proto'] || 'https';
  const host = req.headers.host;

  try {
    if (host) {
      const targetUrl = `${protocol}://${host}/api/nba-data`;
      const response = await fetch(targetUrl);
      const data = await response.json();
      res.status(200).json({
        ok: true,
        refreshedAt: new Date().toISOString(),
        isLiveApi: Boolean(data.isLiveApi),
        source: data.source,
        gamesCount: Array.isArray(data.games) ? data.games.length : 0,
        playersCount: Array.isArray(data.players) ? data.players.length : 0,
        injuriesCount: Array.isArray(data.injuries) ? data.injuries.length : 0
      });
      return;
    }
    res.status(200).json({ ok: true, refreshedAt: new Date().toISOString(), note: 'No host header present' });
  } catch (error) {
    res.status(500).json({ ok: false, error: error.message || 'Cron refresh failed' });
  }
}
