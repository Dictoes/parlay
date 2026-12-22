export const STORAGE_KEY = 'parlaypaldo_slip_v1';
export const SAVED_SLIPS_KEY = 'parlaypaldo_saved_v1';
export const DEFAULT_STAKE = 500;

export function formatPhp(amount, decimals = 2) {
  const n = Number(amount);
  const safe = Number.isFinite(n) ? n : 0;
  return `₱${safe.toLocaleString('en-PH', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  })}`;
}

export const TEAM_NAMES = {
  ATL: 'Atlanta Hawks',
  BOS: 'Boston Celtics',
  BKN: 'Brooklyn Nets',
  CHA: 'Charlotte Hornets',
  CHI: 'Chicago Bulls',
  CLE: 'Cleveland Cavaliers',
  DAL: 'Dallas Mavericks',
  DEN: 'Denver Nuggets',
  DET: 'Detroit Pistons',
  GSW: 'Golden State Warriors',
  HOU: 'Houston Rockets',
  IND: 'Indiana Pacers',
  LAC: 'LA Clippers',
  LAL: 'Los Angeles Lakers',
  MEM: 'Memphis Grizzlies',
  MIA: 'Miami Heat',
  MIL: 'Milwaukee Bucks',
  MIN: 'Minnesota Timberwolves',
  NOP: 'New Orleans Pelicans',
  NYK: 'New York Knicks',
  OKC: 'Oklahoma City Thunder',
  ORL: 'Orlando Magic',
  PHI: 'Philadelphia 76ers',
  PHX: 'Phoenix Suns',
  POR: 'Portland Trail Blazers',
  SAC: 'Sacramento Kings',
  SAS: 'San Antonio Spurs',
  TOR: 'Toronto Raptors',
  UTA: 'Utah Jazz',
  WAS: 'Washington Wizards'
};

export const TEAM_COLORS = {
  ATL: { primary: '#C8102E', secondary: '#FDB927' },
  BOS: { primary: '#007A33', secondary: '#BA9653' },
  BKN: { primary: '#1A1A1A', secondary: '#5B6573' },
  CHA: { primary: '#1D1160', secondary: '#00788C' },
  CHI: { primary: '#CE1141', secondary: '#111111' },
  CLE: { primary: '#6F263D', secondary: '#FFB81C' },
  DAL: { primary: '#00538C', secondary: '#002B5E' },
  DEN: { primary: '#0E2240', secondary: '#FEC524' },
  DET: { primary: '#C8102E', secondary: '#1D42BA' },
  GSW: { primary: '#1D428A', secondary: '#FFC72C' },
  HOU: { primary: '#CE1141', secondary: '#0F172A' },
  IND: { primary: '#002D62', secondary: '#FDBB30' },
  LAC: { primary: '#C8102E', secondary: '#1D428A' },
  LAL: { primary: '#552583', secondary: '#FDB927' },
  MEM: { primary: '#12173F', secondary: '#5D76A9' },
  MIA: { primary: '#98002E', secondary: '#F9A01B' },
  MIL: { primary: '#00471B', secondary: '#EEE1C6' },
  MIN: { primary: '#0C2340', secondary: '#236192' },
  NOP: { primary: '#0C2340', secondary: '#C8102E' },
  NYK: { primary: '#006BB6', secondary: '#F58426' },
  OKC: { primary: '#007AC1', secondary: '#EF3B24' },
  ORL: { primary: '#0077C0', secondary: '#111827' },
  PHI: { primary: '#006BB6', secondary: '#ED174C' },
  PHX: { primary: '#1D1160', secondary: '#E56020' },
  POR: { primary: '#E03A3E', secondary: '#111827' },
  SAC: { primary: '#5A2D81', secondary: '#334155' },
  SAS: { primary: '#1E293B', secondary: '#94A3B8' },
  TOR: { primary: '#CE1141', secondary: '#111827' },
  UTA: { primary: '#002B5C', secondary: '#00471B' },
  WAS: { primary: '#002B5C', secondary: '#E31837' }
};

export function getTeamColor(abbr) {
  return TEAM_COLORS[String(abbr || '').toUpperCase()] || { primary: '#1E2D47', secondary: '#247CFF' };
}

export const MARKETS = {
  pts: { label: 'PTS', full: 'Points', min: 6, max: 40, step: 0.5, defaultLine: 15, sd: 5.6, waterStep: 2 },
  reb: { label: 'REB', full: 'Rebounds', min: 2.5, max: 16.5, step: 0.5, defaultLine: 6.5, sd: 2.7, waterStep: 1 },
  ast: { label: 'AST', full: 'Assists', min: 1.5, max: 12.5, step: 0.5, defaultLine: 5.5, sd: 2.2, waterStep: 1 },
  tpm: { label: '3PM', full: '3-Pointers', min: 0.5, max: 6.5, step: 0.5, defaultLine: 2.5, sd: 1.35, waterStep: 0.5 },
  pra: { label: 'PRA', full: 'Pts + Reb + Ast', min: 14.5, max: 54.5, step: 0.5, defaultLine: 30.5, sd: 7.6, waterStep: 3 },
  pr: { label: 'P+R', full: 'Pts + Reb', min: 10.5, max: 48.5, step: 0.5, defaultLine: 24.5, sd: 6.6, waterStep: 2.5 },
  pa: { label: 'P+A', full: 'Pts + Ast', min: 10.5, max: 46.5, step: 0.5, defaultLine: 22.5, sd: 6.4, waterStep: 2.5 },
  ra: { label: 'R+A', full: 'Reb + Ast', min: 4.5, max: 22.5, step: 0.5, defaultLine: 10.5, sd: 3.5, waterStep: 1.5 },
  stocks: { label: 'STL+BLK', full: 'Steals + Blocks', min: 0.5, max: 5.5, step: 0.5, defaultLine: 1.5, sd: 1.2, waterStep: 0.5 }
};

export const MARKET_LIST = Object.keys(MARKETS);

export const ALT_PRESETS = [
  { label: '10+ PTS', market: 'pts', line: 10 },
  { label: '15+ PTS', market: 'pts', line: 15 },
  { label: '20+ PTS', market: 'pts', line: 20 },
  { label: '6+ REB', market: 'reb', line: 6 },
  { label: '8+ REB', market: 'reb', line: 8 },
  { label: '5+ AST', market: 'ast', line: 5 },
  { label: '2+ 3PM', market: 'tpm', line: 2 },
  { label: '30+ PRA', market: 'pra', line: 30 }
];

export function getStatValue(player, market) {
  if (!player) return 0;
  const ppg = Number(player.ppg) || 0;
  const rpg = Number(player.rpg) || 0;
  const apg = Number(player.apg) || 0;
  const tpm = Number(player.tpm) || 0;
  const spg = Number(player.spg) || 0;
  const bpg = Number(player.bpg) || 0;

  switch (market) {
    case 'pts': return ppg;
    case 'reb': return rpg;
    case 'ast': return apg;
    case 'tpm': return tpm;
    case 'pra': return Number((ppg + rpg + apg).toFixed(1));
    case 'pr': return Number((ppg + rpg).toFixed(1));
    case 'pa': return Number((ppg + apg).toFixed(1));
    case 'ra': return Number((rpg + apg).toFixed(1));
    case 'stocks': return Number((spg + bpg).toFixed(1));
    default: return ppg;
  }
}

export function getGameStatValue(gameRow, market) {
  if (!gameRow) return 0;
  const pts = Number(gameRow.pts) || 0;
  const reb = Number(gameRow.reb) || 0;
  const ast = Number(gameRow.ast) || 0;
  const tpm = Number(gameRow.tpm) || 0;
  const stl = Number(gameRow.stl) || 0;
  const blk = Number(gameRow.blk) || 0;

  switch (market) {
    case 'pts': return pts;
    case 'reb': return reb;
    case 'ast': return ast;
    case 'tpm': return tpm;
    case 'pra': return pts + reb + ast;
    case 'pr': return pts + reb;
    case 'pa': return pts + ast;
    case 'ra': return reb + ast;
    case 'stocks': return stl + blk;
    default: return pts;
  }
}

export function americanToDecimal(odds) {
  const o = Number(odds);
  if (!Number.isFinite(o) || o === 0) return 1.91;
  if (o > 0) return Number((1 + o / 100).toFixed(4));
  return Number((1 + 100 / Math.abs(o)).toFixed(4));
}

export function decimalToAmerican(dec) {
  const d = Number(dec);
  if (!Number.isFinite(d) || d <= 1.01) return -10000;
  if (d >= 2) return Math.round((d - 1) * 100);
  return Math.round(-100 / (d - 1));
}

export function americanToImpliedProb(odds) {
  const dec = americanToDecimal(odds);
  return Number((100 / dec).toFixed(1));
}

export function formatAmericanOdds(odds) {
  const o = Math.round(Number(odds));
  if (!Number.isFinite(o) || o === 0) return '-110';
  return o > 0 ? `+${o}` : `${o}`;
}

export function parseAmericanOddsString(val, fallback = -110) {
  if (val === undefined || val === null || val === '') return fallback;
  const cleaned = String(val).replace(/[^\d+-]/g, '');
  if (!cleaned) return fallback;
  if (cleaned.toUpperCase() === 'EVEN') return 100;
  const n = Number(cleaned);
  return Number.isFinite(n) && n !== 0 ? n : fallback;
}

export function getConsensusLine(player, market) {
  const avg = getStatValue(player, market);
  // Sportsbook consensus lines land on .5 increments near the player's season baseline
  const rounded = Math.floor(avg) + 0.5;
  return Math.max(0.5, Number(rounded.toFixed(1)));
}

function computeRecentStdDev(games, market, defaultSd) {
  if (!Array.isArray(games) || games.length < 5) return defaultSd;
  const vals = games.slice(0, 10).map((g) => getGameStatValue(g, market));
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const variance = vals.reduce((acc, v) => acc + (v - mean) ** 2, 0) / vals.length;
  const sd = Math.sqrt(variance);
  // Blend sample std dev with market prior to avoid overfitting small sample
  return Math.max(defaultSd * 0.55, sd * 0.55 + defaultSd * 0.45);
}

export function getModelProjection(player, market, game = null) {
  const seasonAvg = getStatValue(player, market);
  let proj = seasonAvg;

  const logs = Array.isArray(player?.recentGames) ? player.recentGames : [];
  if (logs.length >= 3) {
    const l5Slice = logs.slice(0, 5);
    const l5Avg = l5Slice.reduce((acc, g) => acc + getGameStatValue(g, market), 0) / l5Slice.length;
    proj = seasonAvg * 0.65 + l5Avg * 0.35;
  }

  // Modest live game-total pace adjustment relative to league average (~228.5 O/U)
  const gameTotal = Number(game?.odds?.overUnder);
  if (Number.isFinite(gameTotal) && gameTotal > 180) {
    const factor = Math.max(0.94, Math.min(1.06, 1 + ((gameTotal - 228.5) / 228.5) * 0.55));
    proj *= factor;
  }

  return Number(proj.toFixed(1));
}

function normalCdfApprox(z) {
  // Smooth logistic approximation of standard normal CDF
  return 1 / (1 + Math.exp(-1.702 * z));
}

export function computeHitRates(games, market, line, side = 'over') {
  if (!Array.isArray(games) || games.length === 0) return null;

  const isHit = (val) => (side === 'under' ? val < line : val > line);
  const summarize = (slice) => {
    const total = slice.length;
    const hits = slice.reduce((acc, g) => acc + (isHit(getGameStatValue(g, market)) ? 1 : 0), 0);
    const pct = total > 0 ? Math.round((hits / total) * 100) : 0;
    const dots = slice.map((g) => isHit(getGameStatValue(g, market)));
    return { hits, total, pct, dots };
  };

  const l5 = summarize(games.slice(0, 5));
  const l10 = summarize(games.slice(0, 10));
  const l15 = summarize(games.slice(0, 15));
  const all = summarize(games);

  return { l5, l10, l15, all };
}

function gradeFromEdge(coverProb, projEv, mode) {
  let stars = 1;
  let grade = 'C';

  if (mode === 'alt') {
    if (coverProb >= 82 && projEv >= -3) { stars = 5; grade = 'A+'; }
    else if (coverProb >= 72) { stars = 4; grade = 'A'; }
    else if (coverProb >= 60) { stars = 3; grade = 'B+'; }
    else if (coverProb >= 48) { stars = 2; grade = 'B'; }
    else { stars = 1; grade = 'C'; }
  } else {
    if (projEv >= 12 || (coverProb >= 64 && projEv >= 8)) { stars = 5; grade = 'A+'; }
    else if (projEv >= 6 || coverProb >= 58) { stars = 4; grade = 'A'; }
    else if (projEv >= 1 || coverProb >= 53) { stars = 3; grade = 'B+'; }
    else if (projEv >= -4 || coverProb >= 48) { stars = 2; grade = 'B'; }
    else { stars = 1; grade = 'C'; }
  }

  return { stars, grade };
}

export function evaluateProp(player, market, line, side = 'over', game = null, { isAlt = false } = {}) {
  const meta = MARKETS[market] || MARKETS.pts;
  const seasonAvg = getStatValue(player, market);
  const proj = getModelProjection(player, market, game);
  const rawDiff = proj - line;
  const diff = Number((side === 'under' ? -rawDiff : rawDiff).toFixed(1));

  const sigma = computeRecentStdDev(player?.recentGames, market, meta.sd);
  const z = diff / Math.max(0.6, sigma);
  const rawCover = normalCdfApprox(z);
  const coverProb = Math.max(15, Math.min(95, Math.round(rawCover * 100)));

  // Estimate market American odds
  let odds;
  if (isAlt) {
    // Alt-line fair probability anchored to season avg with ~4.5% sportsbook vig
    const marketDiff = (side === 'under' ? line - seasonAvg : seasonAvg - line);
    const marketProb = Math.max(0.08, Math.min(0.92, normalCdfApprox(marketDiff / Math.max(0.6, meta.sd))));
    const juicedProb = Math.max(0.09, Math.min(0.94, marketProb * 1.045));
    const dec = Math.max(1.06, Math.min(9.5, 1 / juicedProb));
    odds = decimalToAmerican(dec);
  } else {
    // Standard consensus prop line near -110 / -115
    const skew = Math.max(-0.08, Math.min(0.08, ((side === 'under' ? line - seasonAvg : seasonAvg - line) / meta.sd) * 0.14));
    const juicedProb = Math.max(0.38, Math.min(0.64, 0.524 + skew));
    odds = decimalToAmerican(1 / juicedProb);
  }

  const decOdds = americanToDecimal(odds);
  const impliedProb = americanToImpliedProb(odds);
  const projEv = Number((((coverProb / 100) * decOdds - 1) * 100).toFixed(1));

  const hitRates = computeHitRates(player?.recentGames, market, line, side);
  const { stars, grade } = gradeFromEdge(coverProb, projEv, isAlt ? 'alt' : 'consensus');

  return {
    market,
    line,
    side,
    isAlt,
    seasonAvg,
    proj,
    diff,
    sigma: Number(sigma.toFixed(2)),
    coverProb,
    odds,
    oddsFormatted: formatAmericanOdds(odds),
    impliedProb,
    projEv,
    stars,
    grade,
    hitRates
  };
}

export function evaluateBestConsensusSide(player, market, game = null) {
  const line = getConsensusLine(player, market);
  const over = evaluateProp(player, market, line, 'over', game, { isAlt: false });
  const under = evaluateProp(player, market, line, 'under', game, { isAlt: false });
  return over.projEv >= under.projEv ? over : under;
}

export function findGameForTeam(games, teamAbbr) {
  if (!Array.isArray(games) || !teamAbbr) return null;
  return games.find((g) => g.away?.abbr === teamAbbr || g.home?.abbr === teamAbbr) || null;
}

export function getShortGameClock(game) {
  if (!game) return '';
  if (game.isLive) return game.status;
  if (game.isFinal) return 'Final';
  // Shorten e.g. "12/22 - 7:00 PM EST" -> "7:00 PM ET"
  const m = String(game.status || '').match(/(\d{1,2}:\d{2}\s*[AP]M)/i);
  return m ? `${m[1]} ET` : game.status;
}

export function getInjuryShortTag(status) {
  const s = String(status || '').toLowerCase();
  if (!s) return '';
  if (s.includes('out')) return 'OUT';
  if (s.includes('doubt')) return 'DOUBT';
  if (s.includes('quest')) return 'Q';
  if (s.includes('day')) return 'DTD';
  if (s.includes('prob')) return 'PROB';
  return status.toUpperCase().slice(0, 5);
}

export function getInjuryBadgeClass(status) {
  const tag = getInjuryShortTag(status);
  if (tag === 'OUT' || tag === 'DOUBT') return 'bg-red-100 text-red-700 border-red-200';
  if (tag === 'Q' || tag === 'DTD') return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}
