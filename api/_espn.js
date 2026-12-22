const ESPN_TEAM_MAP = {
  NY: 'NYK',
  WSH: 'WAS',
  GS: 'GSW',
  SA: 'SAS',
  NO: 'NOP',
  UTAH: 'UTA',
  PHO: 'PHX'
};

export const ESPN_HEADERS = {
  'User-Agent': 'parlayPALDO-NBA/2.0'
};

export function normalizeTeamAbbr(abbr) {
  const upper = String(abbr || 'NBA').toUpperCase().trim();
  return ESPN_TEAM_MAP[upper] || upper;
}

export function slugifyId(name) {
  return String(name || 'player')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

export function getTeamLogoUrl(espnAbbr) {
  const code = String(espnAbbr || '').toLowerCase().trim();
  if (!code || code === 'nba') return '';
  return `https://a.espncdn.com/i/teamlogos/nba/500/scoreboard/${code}.png`;
}

export function getHeadshotUrl(espnId, explicitHref) {
  if (explicitHref) return explicitHref;
  if (espnId && /^\d+$/.test(String(espnId))) {
    return `https://a.espncdn.com/i/headshots/nba/players/full/${espnId}.png`;
  }
  return '';
}

function formatDateYYYYMMDD(dateObj, timeZone = 'America/New_York') {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(dateObj);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return `${y}${m}${d}`;
}

export function getEasternDateStrings() {
  const now = new Date();
  const today = formatDateYYYYMMDD(now);
  const yesterday = formatDateYYYYMMDD(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const tomorrow = formatDateYYYYMMDD(new Date(now.getTime() + 24 * 60 * 60 * 1000));
  return { yesterday, today, tomorrow };
}

function parseMadeFromSplit(val) {
  if (val === undefined || val === null) return 0;
  const first = String(val).split('-')[0];
  const n = Number(first);
  return Number.isFinite(n) ? n : 0;
}

function parseNum(val) {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function parseGamelogPayload(json, limit = 20) {
  if (!json || !Array.isArray(json.labels) || !Array.isArray(json.seasonTypes) || json.seasonTypes.length === 0) {
    return [];
  }

  const labelIdx = {};
  json.labels.forEach((lbl, idx) => {
    labelIdx[String(lbl).toUpperCase()] = idx;
  });

  const regSeason =
    json.seasonTypes.find((st) => String(st.displayName || '').toLowerCase().includes('regular')) ||
    json.seasonTypes[0];

  const categories = Array.isArray(regSeason?.categories) ? regSeason.categories : [];
  const eventsMeta = json.events && typeof json.events === 'object' ? json.events : {};
  const seen = new Set();
  const rows = [];

  for (const cat of categories) {
    const evList = Array.isArray(cat.events) ? cat.events : [];
    for (const entry of evList) {
      const eventId = String(entry.eventId || '');
      if (!eventId || seen.has(eventId) || !Array.isArray(entry.stats)) continue;
      seen.add(eventId);

      const s = entry.stats;
      const getVal = (key) => (labelIdx[key] !== undefined ? s[labelIdx[key]] : undefined);

      const meta = eventsMeta[eventId] || {};
      const oppEspnAbbr = meta.opponent?.abbreviation || 'NBA';
      const opp = normalizeTeamAbbr(oppEspnAbbr);
      const atVs = meta.atVs || 'vs';
      const gameDate = meta.gameDate || '';

      let dateLabel = '';
      if (gameDate) {
        const dt = new Date(gameDate);
        if (!Number.isNaN(dt.getTime())) {
          dateLabel = dt.toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            timeZone: 'America/New_York'
          });
        }
      }

      const pts = parseNum(getVal('PTS'));
      const reb = parseNum(getVal('REB'));
      const ast = parseNum(getVal('AST'));
      const stl = parseNum(getVal('STL'));
      const blk = parseNum(getVal('BLK'));
      const tov = parseNum(getVal('TO'));
      const min = parseNum(getVal('MIN'));
      const tpm = parseMadeFromSplit(getVal('3PT'));
      const tpa = Number(String(getVal('3PT') || '0-0').split('-')[1]) || 0;
      const fg = String(getVal('FG') || '');
      const fgPct = parseNum(getVal('FG%'));
      const tpRaw = String(getVal('3PT') || '');
      const ft = String(getVal('FT') || '');

      rows.push({
        eventId,
        gameDate,
        dateLabel,
        opp,
        oppLogo: getTeamLogoUrl(oppEspnAbbr),
        atVs,
        matchup: `${atVs === '@' ? '@' : 'vs'} ${opp}`,
        score: meta.score || '',
        result: meta.gameResult || '',
        min,
        fg,
        fgPct,
        threePt: tpRaw,
        ft,
        pts,
        reb,
        ast,
        tpm,
        tpa,
        stl,
        blk,
        tov,
        pra: Number((pts + reb + ast).toFixed(1)),
        pr: Number((pts + reb).toFixed(1)),
        pa: Number((pts + ast).toFixed(1)),
        ra: Number((reb + ast).toFixed(1)),
        stocks: Number((stl + blk).toFixed(1))
      });
    }
  }

  rows.sort((a, b) => {
    const ta = a.gameDate ? Date.parse(a.gameDate) : 0;
    const tb = b.gameDate ? Date.parse(b.gameDate) : 0;
    if (ta && tb) return tb - ta;
    return 0;
  });

  return rows.slice(0, limit);
}

export async function fetchPlayerGamelog(espnId, { timeoutMs = 7000, limit = 20 } = {}) {
  if (!espnId || !/^\d+$/.test(String(espnId))) {
    return [];
  }
  const url = `https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/athletes/${espnId}/gamelog`;
  const resp = await fetch(url, {
    headers: ESPN_HEADERS,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!resp.ok) {
    throw new Error(`ESPN gamelog returned HTTP ${resp.status}`);
  }
  const json = await resp.json();
  return parseGamelogPayload(json, limit);
}

export function computeAvgSlice(games) {
  if (!Array.isArray(games) || games.length === 0) return null;
  const n = games.length;
  const sum = (field) => games.reduce((acc, g) => acc + (Number(g[field]) || 0), 0);
  const avg = (field) => Number((sum(field) / n).toFixed(1));
  return {
    pts: avg('pts'),
    reb: avg('reb'),
    ast: avg('ast'),
    tpm: avg('tpm'),
    pra: avg('pra'),
    pr: avg('pr'),
    pa: avg('pa'),
    ra: avg('ra'),
    stocks: avg('stocks'),
    min: avg('min')
  };
}
