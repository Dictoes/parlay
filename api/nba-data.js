import {
  ESPN_HEADERS,
  normalizeTeamAbbr,
  slugifyId,
  getTeamLogoUrl,
  getHeadshotUrl,
  getEasternDateStrings,
  fetchPlayerGamelog,
  computeAvgSlice
} from './_espn.js';

const ESPN_SCOREBOARD_BASE = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard';
const ESPN_BYATHLETE_BASE = 'https://site.web.api.espn.com/apis/common/v3/sports/basketball/nba/statistics/byathlete';
const ESPN_INJURIES_URL = 'https://site.api.espn.com/apis/site/v2/sports/basketball/nba/injuries';

async function fetchJson(url, timeoutMs = 8000) {
  const resp = await fetch(url, {
    headers: ESPN_HEADERS,
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!resp.ok) {
    throw new Error(`HTTP ${resp.status} for ${url}`);
  }
  return resp.json();
}

function buildCategoryIndexMap(categoriesMeta) {
  const map = {};
  if (!Array.isArray(categoriesMeta)) return map;
  for (const cat of categoriesMeta) {
    if (!cat?.name || !Array.isArray(cat.names)) continue;
    const idxMap = {};
    cat.names.forEach((statName, i) => {
      idxMap[statName] = i;
    });
    map[cat.name] = idxMap;
  }
  return map;
}

function parseByAthleteResponses(responses) {
  const byId = new Map();

  for (const json of responses) {
    if (!json || !Array.isArray(json.athletes)) continue;
    const idxMap = buildCategoryIndexMap(json.categories);

    for (const entry of json.athletes) {
      const ath = entry?.athlete;
      if (!ath?.id || !ath?.displayName) continue;

      const espnId = String(ath.id);
      const cats = Array.isArray(entry.categories) ? entry.categories : [];
      const catVals = {};
      for (const c of cats) {
        if (c?.name && Array.isArray(c.values)) {
          catVals[c.name] = c.values;
        }
      }

      const readStat = (catName, statName) => {
        const i = idxMap[catName]?.[statName];
        if (i === undefined) return 0;
        const val = Number(catVals[catName]?.[i]);
        return Number.isFinite(val) ? val : 0;
      };

      const gp = Math.round(readStat('general', 'gamesPlayed'));
      if (gp < 1) continue;

      const mpg = Number(readStat('general', 'avgMinutes').toFixed(1));
      const rpg = Number(readStat('general', 'avgRebounds').toFixed(1));
      const dd = Math.round(readStat('general', 'doubleDouble'));
      const td = Math.round(readStat('general', 'tripleDouble'));

      const ppg = Number(readStat('offensive', 'avgPoints').toFixed(1));
      const apg = Number(readStat('offensive', 'avgAssists').toFixed(1));
      const tpm = Number(readStat('offensive', 'avgThreePointFieldGoalsMade').toFixed(1));
      const fgPct = Number(readStat('offensive', 'fieldGoalPct').toFixed(1));
      const tpPct = Number(readStat('offensive', 'threePointFieldGoalPct').toFixed(1));
      const ftPct = Number(readStat('offensive', 'freeThrowPct').toFixed(1));
      const tov = Number(readStat('offensive', 'avgTurnovers').toFixed(1));

      const spg = Number(readStat('defensive', 'avgSteals').toFixed(1));
      const bpg = Number(readStat('defensive', 'avgBlocks').toFixed(1));

      if (ppg <= 0 && rpg <= 0 && apg <= 0) continue;

      const espnTeam = String(ath.teamShortName || 'NBA').toUpperCase();
      const team = normalizeTeamAbbr(espnTeam);
      const pos = ath.position?.abbreviation || 'F';

      const pra = Number((ppg + rpg + apg).toFixed(1));
      const pr = Number((ppg + rpg).toFixed(1));
      const pa = Number((ppg + apg).toFixed(1));
      const ra = Number((rpg + apg).toFixed(1));
      const stocks = Number((spg + bpg).toFixed(1));

      const extraParts = [`${gp} GP`];
      if (mpg > 0) extraParts.push(`${mpg} MPG`);
      if (tpm >= 1.5) extraParts.push(`${tpm} 3PM`);
      else if (fgPct >= 52) extraParts.push(`${fgPct}% FG`);
      if (dd >= 5) extraParts.push(`${dd} DD`);

      byId.set(espnId, {
        id: slugifyId(ath.displayName),
        espnId,
        name: ath.displayName,
        team,
        espnTeam,
        teamLogo: getTeamLogoUrl(espnTeam),
        headshot: getHeadshotUrl(espnId, ath.headshot?.href),
        pos,
        gp,
        mpg,
        ppg,
        rpg,
        apg,
        tpm,
        spg,
        bpg,
        tov,
        fgPct,
        tpPct,
        ftPct,
        dd,
        td,
        pra,
        pr,
        pa,
        ra,
        stocks,
        extra: extraParts.join(' • '),
        injury: null,
        recentGames: null,
        l5Avg: null
      });
    }
  }

  return Array.from(byId.values()).sort((a, b) => b.ppg - a.ppg);
}

function parseInjuries(injuriesJson) {
  const list = [];
  const teams = Array.isArray(injuriesJson?.injuries) ? injuriesJson.injuries : [];

  for (const teamBlock of teams) {
    const teamName = teamBlock.displayName || '';
    const items = Array.isArray(teamBlock.injuries) ? teamBlock.injuries : [];

    for (const item of items) {
      const ath = item?.athlete;
      if (!ath?.displayName) continue;

      const espnAbbr = ath.team?.abbreviation || '';
      const team = normalizeTeamAbbr(espnAbbr || teamName.split(' ').pop()?.slice(0, 3) || 'NBA');
      const espnId = ath.id ? String(ath.id) : '';
      const status = String(item.status || 'Day-To-Day').trim();
      const detail = String(item.shortComment || item.longComment || '').trim();

      list.push({
        team,
        teamName,
        teamLogo: getTeamLogoUrl(espnAbbr),
        espnId,
        name: ath.displayName,
        headshot: getHeadshotUrl(espnId, ath.headshot?.href),
        pos: ath.position?.abbreviation || '',
        status,
        detail,
        date: item.date || ''
      });
    }
  }

  return list;
}

function attachInjuriesToPlayers(players, injuries) {
  const byEspnId = new Map();
  const byName = new Map();

  for (const inj of injuries) {
    if (inj.espnId && !byEspnId.has(inj.espnId)) {
      byEspnId.set(inj.espnId, inj);
    }
    const key = inj.name.toLowerCase();
    if (!byName.has(key)) {
      byName.set(key, inj);
    }
  }

  for (const p of players) {
    const hit = (p.espnId && byEspnId.get(p.espnId)) || byName.get(p.name.toLowerCase());
    if (hit) {
      p.injury = { status: hit.status, detail: hit.detail };
    }
  }
}

function parseScoreboardOdds(comp) {
  const o = Array.isArray(comp?.odds) && comp.odds[0] ? comp.odds[0] : null;
  if (!o) return null;

  const overUnder = o.overUnder !== undefined && o.overUnder !== null ? Number(o.overUnder) : null;

  return {
    provider: o.provider?.displayName || o.provider?.name || 'Consensus',
    details: o.details || '',
    spread: o.spread !== undefined && o.spread !== null ? Number(o.spread) : null,
    overUnder,
    homeSpread: o.pointSpread?.home?.close?.line || null,
    homeSpreadOdds: o.pointSpread?.home?.close?.odds || '-110',
    homeSpreadOpen: o.pointSpread?.home?.open?.line || null,
    awaySpread: o.pointSpread?.away?.close?.line || null,
    awaySpreadOdds: o.pointSpread?.away?.close?.odds || '-110',
    awaySpreadOpen: o.pointSpread?.away?.open?.line || null,
    homeML: o.moneyline?.home?.close?.odds || null,
    homeMLOpen: o.moneyline?.home?.open?.odds || null,
    awayML: o.moneyline?.away?.close?.odds || null,
    awayMLOpen: o.moneyline?.away?.open?.odds || null,
    overLine: o.total?.over?.close?.line || (overUnder ? `o${overUnder}` : null),
    overOdds: o.total?.over?.close?.odds || '-110',
    totalOpen: o.total?.over?.open?.line || null,
    underLine: o.total?.under?.close?.line || (overUnder ? `u${overUnder}` : null),
    underOdds: o.total?.under?.close?.odds || '-110'
  };
}

function parseScoreboardGames(scoreboardJson, playersList) {
  if (!scoreboardJson || !Array.isArray(scoreboardJson.events)) {
    return null;
  }

  const playersByEspnId = new Map();
  const playersByName = new Map();
  for (const p of playersList) {
    if (p.espnId) playersByEspnId.set(p.espnId, p);
    playersByName.set(p.name.toLowerCase(), p);
  }

  return scoreboardJson.events.map((ev, index) => {
    const comp = ev.competitions?.[0] || {};
    const competitors = Array.isArray(comp.competitors) ? comp.competitors : [];
    const homeRaw = competitors.find((c) => c.homeAway === 'home') || {};
    const awayRaw = competitors.find((c) => c.homeAway === 'away') || {};

    const state = ev.status?.type?.state || 'pre';
    const isLive = state === 'in';
    const isFinal = state === 'post';
    const statusText = ev.status?.type?.shortDetail || ev.status?.type?.description || 'Scheduled';

    const extractLeaders = (competitor) => {
      if (!Array.isArray(competitor.leaders)) return [];
      const wanted = ['points', 'rebounds', 'assists'];
      const labels = { points: 'PTS', rebounds: 'REB', assists: 'AST' };
      const out = [];

      for (const key of wanted) {
        const catObj = competitor.leaders.find((l) => l.name === key);
        const top = Array.isArray(catObj?.leaders) ? catObj.leaders[0] : null;
        if (top?.athlete) {
          const athId = top.athlete.id ? String(top.athlete.id) : '';
          const fullName = top.athlete.displayName || top.athlete.shortName || 'Player';
          const matched = (athId && playersByEspnId.get(athId)) || playersByName.get(fullName.toLowerCase());
          out.push({
            cat: labels[key],
            name: fullName,
            val: top.displayValue || '',
            espnId: athId,
            headshot: getHeadshotUrl(athId, top.athlete.headshot),
            playerId: matched ? matched.id : null
          });
        }
      }
      return out;
    };

    const formatSide = (raw, fallbackAbbr) => {
      const espnAbbr = String(raw.team?.abbreviation || fallbackAbbr).toUpperCase();
      return {
        abbr: normalizeTeamAbbr(espnAbbr),
        espnAbbr,
        name: raw.team?.displayName || espnAbbr,
        shortName: raw.team?.shortDisplayName || raw.team?.name || espnAbbr,
        logo: raw.team?.logo || getTeamLogoUrl(espnAbbr),
        record: raw.records?.[0]?.summary || '',
        score: raw.score !== undefined && raw.score !== '' ? Number(raw.score) : 0,
        leaders: extractLeaders(raw)
      };
    };

    const away = formatSide(awayRaw, 'AWY');
    const home = formatSide(homeRaw, 'HME');
    const odds = parseScoreboardOdds(comp);

    return {
      id: String(ev.id || `game_${index}`),
      date: ev.date || '',
      name: ev.name || `${away.name} at ${home.name}`,
      shortName: `${away.abbr} @ ${home.abbr}`,
      status: statusText,
      state,
      isLive,
      isFinal,
      venue: comp.venue?.fullName || 'NBA Arena',
      broadcast: comp.broadcasts?.[0]?.names?.[0] || '',
      away,
      home,
      odds
    };
  });
}

async function hydrateTopGamelogs(players, games) {
  const activeTeams = new Set();
  for (const g of games || []) {
    activeTeams.add(g.away.abbr);
    activeTeams.add(g.home.abbr);
  }

  const slatePlayers = players.filter((p) => p.espnId && activeTeams.has(p.team) && p.injury?.status !== 'Out');
  const otherPlayers = players.filter((p) => p.espnId && !activeTeams.has(p.team) && p.injury?.status !== 'Out');

  const targets = [...slatePlayers, ...otherPlayers].slice(0, 18);
  if (targets.length === 0) return;

  const results = await Promise.allSettled(
    targets.map((p) =>
      fetchPlayerGamelog(p.espnId, { timeoutMs: 4000, limit: 10 }).then((logs) => ({
        espnId: p.espnId,
        logs
      }))
    )
  );

  const byEspnId = new Map();
  for (const r of results) {
    if (r.status === 'fulfilled' && r.value.logs.length > 0) {
      byEspnId.set(r.value.espnId, r.value.logs);
    }
  }

  for (const p of players) {
    const logs = p.espnId ? byEspnId.get(p.espnId) : null;
    if (logs && logs.length > 0) {
      p.recentGames = logs;
      p.l5Avg = computeAvgSlice(logs.slice(0, 5));
    }
  }
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 's-maxage=60, stale-while-revalidate=180');

  const dates = getEasternDateStrings();
  const rawDate = String(req.query?.date || '').trim();
  const activeDate = /^\d{8}$/.test(rawDate) ? rawDate : dates.today;
  const scoreboardUrl = `${ESPN_SCOREBOARD_BASE}?dates=${activeDate}`;

  const [scoreboardRes, ptsRes, rebRes, astRes, injuriesRes] = await Promise.allSettled([
    fetchJson(scoreboardUrl, 8000),
    fetchJson(`${ESPN_BYATHLETE_BASE}?limit=80&sort=offensive.avgPoints:desc&isqualified=false`, 8000),
    fetchJson(`${ESPN_BYATHLETE_BASE}?limit=50&sort=general.avgRebounds:desc&isqualified=false`, 8000),
    fetchJson(`${ESPN_BYATHLETE_BASE}?limit=50&sort=offensive.avgAssists:desc&isqualified=false`, 8000),
    fetchJson(ESPN_INJURIES_URL, 8000)
  ]);

  let players = [];
  let games = [];
  let injuries = [];
  let liveGamesSynced = false;
  let liveLeadersSynced = false;
  let liveInjuriesSynced = false;

  const statPayloads = [ptsRes, rebRes, astRes]
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value);

  let season = '';
  if (statPayloads.length > 0) {
    season = String(statPayloads[0]?.currentSeason?.displayName || '').trim();
    players = parseByAthleteResponses(statPayloads);
    liveLeadersSynced = players.length > 0;
  }

  if (injuriesRes.status === 'fulfilled' && injuriesRes.value) {
    injuries = parseInjuries(injuriesRes.value);
    liveInjuriesSynced = injuries.length > 0;
    if (players.length > 0 && injuries.length > 0) {
      attachInjuriesToPlayers(players, injuries);
    }
  }

  if (scoreboardRes.status === 'fulfilled' && scoreboardRes.value) {
    const parsedGames = parseScoreboardGames(scoreboardRes.value, players);
    if (parsedGames !== null) {
      games = parsedGames;
      liveGamesSynced = true;
    }
  }

  if (liveLeadersSynced) {
    await hydrateTopGamelogs(players, games);
  }

  const isLiveApi = liveGamesSynced || liveLeadersSynced;
  const hasOdds = games.some((g) => g.odds && (g.odds.spread !== null || g.odds.overUnder !== null || g.odds.homeML));
  let source = 'ESPN Feed Temporarily Unavailable';
  if (liveGamesSynced && liveLeadersSynced) {
    source = hasOdds ? 'Live ESPN NBA + DraftKings Odds' : 'Live ESPN NBA Feed';
  } else if (liveGamesSynced) {
    source = 'Live ESPN Games';
  } else if (liveLeadersSynced) {
    source = 'Live ESPN Stats';
  }

  res.status(200).json({
    updatedAt: new Date().toISOString(),
    season,
    isLiveApi,
    source,
    activeDate,
    dates,
    liveGamesSynced,
    liveLeadersSynced,
    liveInjuriesSynced,
    games,
    players,
    injuries
  });
}
