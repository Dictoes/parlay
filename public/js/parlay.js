import {
  MARKETS,
  DEFAULT_STAKE,
  formatPhp,
  americanToDecimal,
  decimalToAmerican,
  formatAmericanOdds,
  evaluateProp,
  evaluateBestConsensusSide,
  findGameForTeam,
  getStatValue,
  parseAmericanOddsString,
  getInjuryShortTag
} from './config.js';

export function buildPropLeg(player, evalRes) {
  const sideLabel = evalRes.side === 'under' ? 'Under' : 'Over';
  const lineText = evalRes.isAlt && evalRes.side === 'over' && Number.isInteger(evalRes.line)
    ? `${evalRes.line}+ ${MARKETS[evalRes.market].label}`
    : `${sideLabel} ${evalRes.line} ${MARKETS[evalRes.market].label}`;

  return {
    id: `prop_${player.id}_${evalRes.market}_${evalRes.side}_${evalRes.line}`,
    type: 'prop',
    playerId: player.id,
    espnId: player.espnId || '',
    playerName: player.name,
    team: player.team,
    headshot: player.headshot || '',
    market: evalRes.market,
    side: evalRes.side,
    line: evalRes.line,
    label: lineText,
    odds: evalRes.odds,
    proj: evalRes.proj,
    coverProb: evalRes.coverProb,
    stars: evalRes.stars,
    grade: evalRes.grade,
    isAlt: Boolean(evalRes.isAlt),
    injuryStatus: player.injury?.status || ''
  };
}

export function buildGameLeg(game, betType, side) {
  const odds = game.odds || {};
  let label = '';
  let americanOdds = -110;
  let team = '';

  if (betType === 'spread') {
    const isAway = side === 'away';
    team = isAway ? game.away.abbr : game.home.abbr;
    const line = isAway ? odds.awaySpread : odds.homeSpread;
    americanOdds = parseAmericanOddsString(isAway ? odds.awaySpreadOdds : odds.homeSpreadOdds, -110);
    label = `${team} ${line || ''}`.trim();
  } else if (betType === 'total') {
    const isOver = side === 'over';
    const ou = odds.overUnder || '';
    americanOdds = parseAmericanOddsString(isOver ? odds.overOdds : odds.underOdds, -110);
    label = `${isOver ? 'Over' : 'Under'} ${ou}`;
    team = game.shortName;
  } else {
    const isAway = side === 'away';
    team = isAway ? game.away.abbr : game.home.abbr;
    americanOdds = parseAmericanOddsString(isAway ? odds.awayML : odds.homeML, -110);
    label = `${team} ML`;
  }

  const dec = americanToDecimal(americanOdds);
  // Fair implied probability adjusted slightly for vig
  const coverProb = Math.max(15, Math.min(88, Math.round((1 / dec) * 100 * 0.96)));

  return {
    id: `game_${game.id}_${betType}_${side}`,
    type: 'game',
    gameId: game.id,
    matchup: game.shortName,
    team,
    label,
    betType,
    side,
    odds: americanOdds,
    coverProb,
    stars: coverProb >= 60 ? 4 : 3,
    grade: coverProb >= 60 ? 'B+' : 'B'
  };
}

export function refreshLegLiveMetrics(leg, players, games) {
  if (leg.type === 'prop') {
    const p = players.find((x) => x.id === leg.playerId);
    if (!p) return leg;
    const g = findGameForTeam(games, p.team);
    const ev = evaluateProp(p, leg.market, leg.line, leg.side, g, { isAlt: leg.isAlt });
    return {
      ...leg,
      odds: ev.odds,
      proj: ev.proj,
      coverProb: ev.coverProb,
      stars: ev.stars,
      grade: ev.grade,
      injuryStatus: p.injury?.status || '',
      headshot: p.headshot || leg.headshot
    };
  }
  return leg;
}

export function calculateParlayMetrics(legs, stake = DEFAULT_STAKE) {
  const safeStake = Number.isFinite(Number(stake)) && Number(stake) > 0 ? Number(stake) : DEFAULT_STAKE;
  if (!Array.isArray(legs) || legs.length === 0) {
    return {
      count: 0,
      combinedDecimal: 1,
      combinedAmerican: 0,
      combinedAmericanFormatted: '—',
      impliedProb: 0,
      modelHitProb: 0,
      parlayEv: 0,
      estPayout: 0,
      estProfit: 0,
      avgStars: 0,
      riskGrade: 'Empty'
    };
  }

  let combinedDecimal = 1;
  let modelHitProbDec = 1;
  let starsSum = 0;

  for (const leg of legs) {
    combinedDecimal *= americanToDecimal(leg.odds);
    modelHitProbDec *= Math.max(0.05, Math.min(0.96, (Number(leg.coverProb) || 50) / 100));
    starsSum += Number(leg.stars) || 3;
  }

  const combinedAmerican = decimalToAmerican(combinedDecimal);
  const impliedProb = Number(((1 / combinedDecimal) * 100).toFixed(1));
  const modelHitProb = Math.max(1, Math.min(96, Math.round(modelHitProbDec * 100)));
  const parlayEv = Number(((modelHitProbDec * combinedDecimal - 1) * 100).toFixed(1));
  const estPayout = Number((safeStake * combinedDecimal).toFixed(2));
  const estProfit = Number((estPayout - safeStake).toFixed(2));
  const avgStars = Number((starsSum / legs.length).toFixed(1));

  let riskGrade = 'Balanced';
  if (modelHitProb >= 50) riskGrade = 'High Floor';
  else if (modelHitProb >= 28) riskGrade = 'Balanced';
  else riskGrade = 'Longshot';

  return {
    count: legs.length,
    combinedDecimal: Number(combinedDecimal.toFixed(3)),
    combinedAmerican,
    combinedAmericanFormatted: formatAmericanOdds(combinedAmerican),
    impliedProb,
    modelHitProb,
    parlayEv,
    estPayout,
    estProfit,
    avgStars,
    riskGrade
  };
}

export function buildAutoParlay(players, games, options = {}) {
  const {
    mode = 'safe3',
    legCount = 3,
    risk = 'safe',
    market = 'ALL',
    slateOnly = false
  } = options;

  const activeTeams = new Set();
  for (const g of games || []) {
    if (g.away?.abbr) activeTeams.add(g.away.abbr);
    if (g.home?.abbr) activeTeams.add(g.home.abbr);
  }

  let eligible = (players || []).filter((p) => getInjuryShortTag(p.injury?.status) !== 'OUT');
  if (slateOnly && activeTeams.size > 0) {
    const onSlate = eligible.filter((p) => activeTeams.has(p.team));
    if (onSlate.length >= 4) eligible = onSlate;
  }

  const marketsToScan = market && market !== 'ALL'
    ? [market]
    : (mode === 'rebast' ? ['reb', 'ast'] : ['pts', 'reb', 'ast', 'pra', 'tpm']);

  const targetLegs =
    mode === 'safe3' ? 3 :
      mode === 'balanced4' ? 4 :
        mode === 'rebast' ? 3 :
          mode === 'gameAndProps' ? 4 :
            Math.max(2, Math.min(6, Number(legCount) || 3));

  const useAltFloor = mode === 'safe3' || mode === 'rebast' || (mode === 'custom' && risk === 'safe');
  const candidates = [];

  for (const p of eligible) {
    const game = findGameForTeam(games, p.team);
    for (const m of marketsToScan) {
      if (useAltFloor) {
        const avg = getStatValue(p, m);
        const meta = MARKETS[m];
        let floorLine;
        if (m === 'pts') floorLine = Math.max(10, Math.floor((avg - 5.5) / 5) * 5);
        else if (m === 'pra') floorLine = Math.max(15, Math.floor((avg - 7.5) / 5) * 5);
        else if (m === 'tpm') floorLine = Math.max(1, Math.floor(avg - 0.8));
        else if (m === 'reb') floorLine = Math.max(4, Math.floor(avg - 2.2));
        else if (m === 'ast') floorLine = Math.max(3, Math.floor(avg - 1.8));
        else floorLine = Math.max(meta.min, Math.floor(avg - meta.waterStep * 1.5));

        if (floorLine >= avg) continue;
        const ev = evaluateProp(p, m, floorLine, 'over', game, { isAlt: true });
        if (ev.coverProb >= 66) {
          candidates.push({ player: p, ev, score: ev.coverProb * 1.2 + ev.projEv * 0.4 });
        }
      } else {
        const ev = evaluateBestConsensusSide(p, m, game);
        const score = risk === 'longshot'
          ? (ev.projEv * 1.4 + (ev.odds > 0 ? 10 : 0))
          : (ev.projEv * 1.5 + ev.coverProb * 0.6);
        candidates.push({ player: p, ev, score });
      }
    }
  }

  candidates.sort((a, b) => b.score - a.score);

  const legs = [];
  const usedTeams = new Set();

  if (mode === 'gameAndProps') {
    const gameWithOdds = (games || []).find((g) => g.odds && g.odds.homeSpread && g.odds.awaySpread);
    if (gameWithOdds) {
      const homeFav = Number(gameWithOdds.odds.spread) < 0;
      const gLeg = buildGameLeg(gameWithOdds, 'spread', homeFav ? 'home' : 'away');
      legs.push(gLeg);
      usedTeams.add(gameWithOdds.away.abbr);
      usedTeams.add(gameWithOdds.home.abbr);
    }
  }

  for (const c of candidates) {
    if (legs.length >= targetLegs) break;
    if (usedTeams.has(c.player.team)) continue;
    usedTeams.add(c.player.team);
    legs.push(buildPropLeg(c.player, c.ev));
  }

  return legs;
}

export function waterDownLeg(leg, players, games) {
  if (leg.type !== 'prop') return null;
  const p = players.find((x) => x.id === leg.playerId);
  if (!p) return null;
  const meta = MARKETS[leg.market];
  if (!meta) return null;

  const isUnder = leg.side === 'under';
  const nextLine = isUnder
    ? Number(Math.min(meta.max, leg.line + meta.waterStep).toFixed(1))
    : Number(Math.max(meta.min, leg.line - meta.waterStep).toFixed(1));

  if (nextLine === leg.line) return null;

  const g = findGameForTeam(games, p.team);
  const ev = evaluateProp(p, leg.market, nextLine, leg.side, g, { isAlt: true });
  return buildPropLeg(p, ev);
}

export function computeSlipWarnings(legs, players) {
  const warnings = [];
  const teamCounts = {};
  const playerMarkets = new Set();

  for (const leg of legs) {
    if (leg.type === 'prop') {
      const p = players.find((x) => x.id === leg.playerId);
      const injStatus = p?.injury?.status || leg.injuryStatus || '';
      const tag = getInjuryShortTag(injStatus);
      if (tag === 'OUT' || tag === 'DOUBT') {
        warnings.push({
          level: 'danger',
          text: `${leg.playerName} is listed as ${injStatus.toUpperCase()}. Consider replacing this leg.`
        });
      } else if (tag === 'Q' || tag === 'DTD') {
        warnings.push({
          level: 'warn',
          text: `${leg.playerName} is ${injStatus} — monitor tip-off injury report.`
        });
      }

      const pmKey = `${leg.playerId}_${leg.market}`;
      if (playerMarkets.has(pmKey)) {
        warnings.push({
          level: 'warn',
          text: `Duplicate market on ${leg.playerName} (${MARKETS[leg.market].label}).`
        });
      }
      playerMarkets.add(pmKey);

      teamCounts[leg.team] = (teamCounts[leg.team] || 0) + 1;
    }
  }

  for (const [team, count] of Object.entries(teamCounts)) {
    if (count >= 2) {
      warnings.push({
        level: 'info',
        text: `Same-team correlation: ${count} legs from ${team}. Diversify teams to lower blowout risk.`
      });
    }
  }

  if (legs.length >= 5) {
    warnings.push({
      level: 'info',
      text: `${legs.length}-leg parlay compounds variance. 3–4 legs maximizes hit rate consistency.`
    });
  }

  return warnings;
}

export function formatSlipText(legs, metrics, stake, syncLabel) {
  const lines = [`parlayPALDO NBA Ticket (${syncLabel})`];
  legs.forEach((leg, i) => {
    lines.push(
      `${i + 1}. ${leg.type === 'prop' ? `${leg.playerName} (${leg.team}) — ` : `${leg.matchup} — `}${leg.label} (${formatAmericanOdds(leg.odds)})`
    );
  });
  lines.push(`Combined Odds: ${metrics.combinedAmericanFormatted} | Est. Hit: ${metrics.modelHitProb}%`);
  lines.push(`Wager: ${formatPhp(stake)} -> Est. Payout: ${formatPhp(metrics.estPayout)} (PHP)`);
  return lines.join('\n');
}
