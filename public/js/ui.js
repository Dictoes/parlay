import {
  MARKETS,
  MARKET_LIST,
  ALT_PRESETS,
  TEAM_NAMES,
  getTeamColor,
  getStatValue,
  getGameStatValue,
  evaluateProp,
  evaluateBestConsensusSide,
  findGameForTeam,
  getShortGameClock,
  getInjuryShortTag,
  getInjuryBadgeClass,
  formatAmericanOdds,
  formatPhp,
  computeHitRates,
  parseAmericanOddsString
} from './config.js';
import { calculateParlayMetrics, computeSlipWarnings } from './parlay.js';

let analyzerChart = null;

const ICONS = {
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>',
  radar: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  award: '<circle cx="12" cy="8" r="5.5"/><path d="M15.5 13 17 22l-5-3-5 3 1.5-9"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  plus: '<path d="M12 5v14"/><path d="M5 12h14"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>'
};

function icon(name, cls = 'w-3.5 h-3.5') {
  const path = ICONS[name] || '';
  return `<svg class="${cls} shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

const TOOLS_SHOWCASE = [
  {
    id: 'cheatsheet',
    title: 'PROP BET CHEAT SHEET',
    subtitle: 'Rank every NBA prop by live projection, +EV edge, and L5 hit-rate streak.',
    gradient: 'linear-gradient(135deg, #0b2e26 0%, #103c32 50%, #0d1b2a 100%)',
    iconBg: 'bg-[#2DC47D] text-[#06131C]',
    iconSvg: '<path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="4" rx="1"/><path d="M9 12h6"/><path d="M9 16h4"/>'
  },
  {
    id: 'wizard',
    title: 'PARLAY WIZARD',
    subtitle: 'Auto-build independent 2–6 leg tickets skipping injured players automatically.',
    gradient: 'linear-gradient(135deg, #1d1545 0%, #2a1d63 50%, #0f1b33 100%)',
    iconBg: 'bg-purple-500 text-white',
    iconSvg: '<path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/>'
  },
  {
    id: 'analyzer',
    title: 'PROP ANALYZER',
    subtitle: 'Real ESPN season game logs, hit/miss charts, and interactive alt-line ladders.',
    gradient: 'linear-gradient(135deg, #0e2547 0%, #173a70 50%, #0c1729 100%)',
    iconBg: 'bg-[#247CFF] text-white',
    iconSvg: '<path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/>'
  },
  {
    id: 'odds',
    title: 'LIVE NBA ODDS',
    subtitle: 'Real-time DraftKings spreads, totals, and moneylines with one-click slip adds.',
    gradient: 'linear-gradient(135deg, #3a230b 0%, #4d2e0c 50%, #10192b 100%)',
    iconBg: 'bg-[#F5B731] text-[#07131D]',
    iconSvg: '<line x1="18" x2="18" y1="20" y2="10"/><line x1="12" x2="12" y1="20" y2="4"/><line x1="6" x2="6" y1="20" y2="14"/>'
  }
];

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getInitials(name) {
  const parts = String(name || 'NB').trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[parts.length - 1]?.[0] || '')).toUpperCase();
}

function renderAvatarHtml(player, sizeClass = 'w-9 h-9') {
  const initials = esc(getInitials(player?.name));
  const tc = getTeamColor(player?.team);
  const src = player?.headshot ? esc(player.headshot) : '';
  if (!src) {
    return `<div class="${sizeClass} rounded-full text-white text-[11px] font-black flex items-center justify-center shrink-0 border border-white/15" style="background:${tc.primary}">${initials}</div>`;
  }
  return `
    <div class="relative ${sizeClass} rounded-full border border-white/15 overflow-hidden shrink-0 flex items-center justify-center" style="background:${tc.primary}">
      <span class="text-[10px] font-black text-white">${initials}</span>
      <img src="${src}" alt="${esc(player?.name)}" loading="lazy"
        class="absolute inset-0 w-full h-full object-cover object-top"
        onerror="this.style.display='none'" />
    </div>
  `;
}

function renderTeamLogoHtml(logoUrl, abbr, sizeClass = 'w-5 h-5') {
  if (!logoUrl) {
    const tc = getTeamColor(abbr);
    return `<span class="inline-flex ${sizeClass} items-center justify-center rounded text-white text-[9px] font-black shrink-0" style="background:${tc.primary}">${esc(abbr)}</span>`;
  }
  return `<img src="${esc(logoUrl)}" alt="${esc(abbr)}" loading="lazy" class="${sizeClass} object-contain shrink-0 drop-shadow" onerror="this.style.display='none'" />`;
}

const STAR_PATH = 'M9.049 2.927c.3-.921 1.603-.921 1.902 0l1.286 3.957a1 1 0 00.95.69h4.162c.969 0 1.371 1.24.588 1.81l-3.368 2.447a1 1 0 00-.364 1.118l1.287 3.957c.3.921-.755 1.688-1.54 1.118l-3.368-2.447a1 1 0 00-1.175 0l-3.368 2.447c-.784.57-1.838-.197-1.539-1.118l1.287-3.957a1 1 0 00-.364-1.118L2.063 9.384c-.783-.57-.38-1.81.588-1.81h4.162a1 1 0 00.95-.69l1.286-3.957z';

function renderStarsHtml(stars) {
  let out = `<span class="inline-flex items-center gap-[1px]" aria-label="${stars} out of 5 stars">`;
  for (let i = 1; i <= 5; i++) {
    out += `<svg class="w-3.5 h-3.5 ${i <= stars ? 'star-on' : 'star-off'}" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="${STAR_PATH}"/></svg>`;
  }
  out += '</span>';
  return out;
}

function gradePillClass(grade) {
  if (grade === 'A+') return 'grade-aplus';
  if (grade === 'A') return 'grade-a';
  if (grade === 'B+') return 'grade-bplus';
  if (grade === 'B') return 'grade-b';
  return 'grade-c';
}

function renderDarkInjuryPill(injury) {
  if (!injury?.status) return '';
  const tag = getInjuryShortTag(injury.status);
  if (!tag) return '';
  const cls =
    tag === 'OUT' || tag === 'DOUBT'
      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
      : tag === 'Q' || tag === 'DTD'
        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
        : 'bg-slate-700/70 text-slate-300 border-slate-600';
  const title = esc(`${injury.status}${injury.detail ? ': ' + injury.detail : ''}`);
  return `<span title="${title}" class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-extrabold border leading-none ${cls}">${esc(tag)}</span>`;
}

function renderL5Dots(hitRates, espnId, playerId) {
  if (!hitRates?.l5 || hitRates.l5.total === 0) {
    if (espnId) {
      return `<button data-inspect-player="${esc(playerId)}" class="inline-flex items-center gap-1 text-[10px] font-bold text-[#60A5FA] hover:text-white whitespace-nowrap transition"><span>View L10</span>${icon('arrowRight', 'w-3 h-3')}</button>`;
    }
    return '<span class="text-[11px] text-slate-500">—</span>';
  }
  const { dots, hits, total, pct } = hitRates.l5;
  const pctCls = pct >= 80 ? 'text-[#2DC47D]' : pct >= 60 ? 'text-slate-200' : 'text-[#F43F5E]';
  return `
    <div class="flex flex-col items-center gap-1" title="Last ${total} games: ${hits}/${total} hit">
      <div class="flex items-center gap-1">
        ${dots.map((w) => `<span class="hit-dot ${w ? 'hit-dot-win' : 'hit-dot-loss'}"></span>`).join('')}
      </div>
      <span class="text-[10px] font-extrabold ${pctCls}">${hits}/${total} (${pct}%)</span>
    </div>
  `;
}

function staggerAttr(idx) {
  const delay = Math.min(idx, 10) * 35;
  return `style="animation-delay:${delay}ms"`;
}

export function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;
  const el = document.createElement('div');
  const tone =
    type === 'error'
      ? 'bg-rose-950/95 border-rose-500/60 text-rose-100'
      : type === 'info'
        ? 'bg-[#111B2E]/95 border-[#247CFF]/60 text-blue-100'
        : 'bg-[#082419]/95 border-[#2DC47D]/60 text-emerald-100';
  el.className = `pointer-events-auto px-3.5 py-2.5 rounded-xl border text-xs font-bold shadow-2xl backdrop-blur-md transition-all duration-200 ${tone}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    setTimeout(() => el.remove(), 220);
  }, 2600);
}

export function renderHeaderAndNav(state) {
  const labelEl = document.getElementById('feedStatusLabel');
  if (labelEl) labelEl.textContent = state.isLiveApi ? 'Live Sync' : 'Snapshot';

  const heroStatus = document.getElementById('heroStatusText');
  if (heroStatus) heroStatus.textContent = `${state.syncLabel} • Free & Auto-Synced`;

  const dot = document.getElementById('feedStatusDot');
  if (dot) {
    dot.className = state.isLiveApi
      ? 'w-2 h-2 rounded-full bg-[#2DC47D] pulse-dot'
      : 'w-2 h-2 rounded-full bg-amber-400';
  }

  const autoText = document.getElementById('autoSyncText');
  if (autoText) {
    autoText.textContent = state.autoSyncEnabled ? `Auto ${state.autoSyncSecondsLeft}s` : 'Auto OFF';
  }

  document.querySelectorAll('.bp-pill-tab').forEach((btn) => {
    btn.classList.toggle('bp-pill-tab-active', btn.dataset.tab === state.activeTab);
  });

  document.querySelectorAll('.bp-mobile-nav-btn[data-tab]').forEach((btn) => {
    const active = btn.dataset.tab === state.activeTab;
    btn.classList.toggle('text-[#247CFF]', active);
    btn.classList.toggle('text-slate-400', !active);
  });

  document.querySelectorAll('.tab-view').forEach((sec) => {
    sec.classList.toggle('hidden', sec.id !== `view-${state.activeTab}`);
  });

  const hd = document.getElementById('headerDateSelect');
  if (hd) hd.value = state.dateSlot;
  const md = document.getElementById('mobileDateSelect');
  if (md) md.value = state.dateSlot;

  const oddsBadge = document.getElementById('oddsDateBadge');
  if (oddsBadge) {
    const slotLabel = state.dateSlot === 'yesterday' ? 'Yesterday' : state.dateSlot === 'tomorrow' ? 'Tomorrow' : 'Today';
    const dStr = state.activeDate ? `${state.activeDate.slice(4, 6)}/${state.activeDate.slice(6, 8)}` : '';
    oddsBadge.textContent = dStr ? `${slotLabel} (${dStr})` : slotLabel;
  }
}

export function buildBannerMessages(state) {
  const msgs = [];
  const activeTeams = new Set((state.games || []).flatMap((g) => [g.away.abbr, g.home.abbr]));

  // Find hottest L5 streak on active slate
  for (const p of state.players || []) {
    if (!Array.isArray(p.recentGames) || p.recentGames.length < 5) continue;
    const g = findGameForTeam(state.games, p.team);
    const ev = evaluateBestConsensusSide(p, 'pts', g);
    if (ev.hitRates?.l5 && ev.hitRates.l5.hits >= 4) {
      msgs.push({
        text: `${p.name} (${p.team}) hit ${ev.side === 'under' ? 'Under' : 'Over'} ${ev.line} PTS in ${ev.hitRates.l5.hits}/5 recent games (${ev.oddsFormatted})`,
        action: 'inspect',
        playerId: p.id,
        market: 'pts'
      });
    }
    if (msgs.length >= 2) break;
  }

  // Add game odds highlight
  const gOdds = (state.games || []).find((g) => g.odds?.details);
  if (gOdds) {
    msgs.push({
      text: `Live DraftKings Line: ${gOdds.shortName} • ${gOdds.odds.details}${gOdds.odds.overUnder ? ` • O/U ${gOdds.odds.overUnder}` : ''} (${getShortGameClock(gOdds)})`,
      action: 'tab',
      tab: 'odds'
    });
  }

  if (state.players?.length) {
    const top = state.players[0];
    msgs.push({
      text: `${state.players.length} live NBA players & ${state.games.length} ${activeTeams.size ? 'slate' : ''} games synced automatically • Click to view Prop Cheat Sheet`,
      action: 'tab',
      tab: 'cheatsheet'
    });
  }

  return msgs.length > 0
    ? msgs
    : [{ text: 'Live NBA scores, DraftKings lines & player props — all tools unlocked free', action: 'tab', tab: 'picks' }];
}

export function renderTopBanner(state) {
  const el = document.getElementById('topBannerText');
  if (!el) return;
  const msgs = buildBannerMessages(state);
  const current = msgs[state.bannerIndex % msgs.length];
  el.textContent = current.text;
  el.classList.remove('bp-banner-swap');
  void el.offsetWidth;
  el.classList.add('bp-banner-swap');
}

export function renderTrendingNow(state) {
  const el = document.getElementById('trendingNowList');
  if (!el) return;

  const items = [];
  const activeTeams = new Set((state.games || []).flatMap((g) => [g.away.abbr, g.home.abbr]));
  const slateStars = (state.players || []).filter((p) => activeTeams.has(p.team)).slice(0, 3);
  const leagueStars = (state.players || []).slice(0, 4);
  const chosen = [];
  const seen = new Set();

  for (const p of [...slateStars, ...leagueStars]) {
    if (seen.has(p.id) || chosen.length >= 4) continue;
    seen.add(p.id);
    chosen.push(p);
    items.push(`<button data-inspect-player="${esc(p.id)}" class="hover:text-[#247CFF] transition font-bold">${esc(p.name)}</button>`);
  }

  const topGame = (state.games || [])[0];
  if (topGame) {
    items.push(`<button data-jump-tab="odds" class="hover:text-[#247CFF] transition font-bold">${esc(topGame.away.abbr)} vs ${esc(topGame.home.abbr)} Odds</button>`);
  }
  items.push(`<button data-jump-tab="cheatsheet" class="hover:text-[#247CFF] transition font-bold">NBA Player Props</button>`);

  el.innerHTML = items.join('<span class="text-slate-300 font-normal">|</span>');
}

export function renderScoreStrip(state) {
  const el = document.getElementById('liveScoreStrip');
  if (!el) return;

  if (!state.games || state.games.length === 0) {
    el.innerHTML = `<div class="px-3.5 py-2.5 rounded-xl bg-[#111B2E] border border-white/[0.07] text-xs text-slate-400">No NBA games scheduled for this date — switch Slate in the top bar for Yesterday or Tomorrow.</div>`;
    return;
  }

  el.innerHTML = state.games.map((g, idx) => {
    const isLive = g.isLive;
    const isPre = g.state === 'pre';
    const clock = getShortGameClock(g);
    return `
      <button data-ticker-game="${esc(g.away.abbr)},${esc(g.home.abbr)}" ${staggerAttr(idx)}
        class="bp-score-chip bp-card-reveal shrink-0 rounded-xl px-3 py-2 flex flex-col gap-1 min-w-[168px] text-left ${isLive ? 'border-emerald-500/50' : ''}">
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10px] font-extrabold ${isLive ? 'text-[#2DC47D]' : 'text-slate-400'}">${esc(clock)}</span>
          ${g.odds?.details ? `<span class="text-[9px] font-bold text-[#F5B731]">${esc(g.odds.details)}</span>` : ''}
        </div>
        <div class="flex items-center justify-between gap-2 text-xs font-extrabold text-white num-tab">
          <span class="flex items-center gap-1">${renderTeamLogoHtml(g.away.logo, g.away.abbr, 'w-4 h-4')}${esc(g.away.abbr)} <span class="text-slate-400 font-semibold">${isPre ? (g.away.record || '') : g.away.score}</span></span>
          <span class="text-slate-500 text-[10px]">@</span>
          <span class="flex items-center gap-1">${renderTeamLogoHtml(g.home.logo, g.home.abbr, 'w-4 h-4')}${esc(g.home.abbr)} <span class="text-slate-400 font-semibold">${isPre ? (g.home.record || '') : g.home.score}</span></span>
        </div>
      </button>
    `;
  }).join('');
}

function buildPicksForYouFeed(state) {
  const filter = state.picksMarketFilter || 'ALL';
  const cards = [];

  // 1. Live Game Line Cards (from DraftKings odds)
  if (filter === 'ALL' || filter === 'games') {
    for (const g of state.games || []) {
      if (!g.odds) continue;
      const spreadNum = Number(g.odds.spread);
      const favIsHome = Number.isFinite(spreadNum) ? spreadNum < 0 : true;
      const pickSide = favIsHome ? 'home' : 'away';
      const pickTeam = favIsHome ? g.home : g.away;
      const spreadLine = favIsHome ? g.odds.homeSpread : g.odds.awaySpread;
      const spreadOdds = favIsHome ? g.odds.homeSpreadOdds : g.odds.awaySpreadOdds;
      const openLine = favIsHome ? g.odds.homeSpreadOpen : g.odds.awaySpreadOpen;
      const legId = `game_${g.id}_spread_${pickSide}`;

      if (spreadLine) {
        const moved = openLine && openLine !== spreadLine
          ? `Line moved from ${openLine} to ${spreadLine}`
          : `Live ${g.odds.provider || 'DraftKings'} spread`;
        cards.push({
          kind: 'game',
          score: 96,
          legId,
          game: g,
          betType: 'spread',
          side: pickSide,
          title: `${pickTeam.abbr}, Spread`,
          subtitle: `${g.away.abbr} at ${g.home.abbr} • ${getShortGameClock(g)}`,
          chipLabel: `${spreadLine} Spread (${spreadOdds || '-110'})`,
          chipSub: g.odds.provider || 'DK',
          signalIcon: 'radar',
          signalTitle: 'Live Market Line',
          signalBadge: g.odds.overUnder ? `O/U ${g.odds.overUnder}` : 'Live',
          signalTone: 'text-[#60A5FA]',
          rationale: `${moved}. ${g.away.shortName} (${g.away.record || '—'}) visits ${g.home.shortName} (${g.home.record || '—'}).`
        });
      }

      if (g.odds.overUnder && filter === 'games') {
        cards.push({
          kind: 'game',
          score: 88,
          legId: `game_${g.id}_total_over`,
          game: g,
          betType: 'total',
          side: 'over',
          title: `${g.away.abbr} @ ${g.home.abbr}, Over`,
          subtitle: `Game Total • ${getShortGameClock(g)}`,
          chipLabel: `Over ${g.odds.overUnder} (${g.odds.overOdds || '-110'})`,
          chipSub: g.odds.provider || 'DK',
          signalIcon: 'flame',
          signalTitle: 'Game Total',
          signalBadge: `${g.odds.overUnder} pts`,
          signalTone: 'text-[#F5B731]',
          rationale: `Live total at ${g.odds.overUnder}${g.odds.totalOpen ? ` (opened ${g.odds.totalOpen})` : ''} via ${g.odds.provider || 'DraftKings'}.`
        });
      }
    }
  }

  // 2. Top Live Player Prop Cards
  if (filter !== 'games') {
    const activeTeams = new Set((state.games || []).flatMap((g) => [g.away.abbr, g.home.abbr]));
    const marketsToCheck = filter === 'ALL' ? ['pts', 'reb', 'ast', 'tpm', 'pra'] : [filter];
    let pool = (state.players || []).filter((p) => getInjuryShortTag(p.injury?.status) !== 'OUT');
    const slatePool = pool.filter((p) => activeTeams.has(p.team));
    if (slatePool.length >= 4) pool = slatePool;

    const propCandidates = [];
    for (const p of pool) {
      const game = findGameForTeam(state.games, p.team);
      for (const m of marketsToCheck) {
        if (getStatValue(p, m) < 0.8) continue;
        const ev = evaluateBestConsensusSide(p, m, game);
        const l5Boost = ev.hitRates?.l5 && ev.hitRates.l5.hits >= 4 ? 12 : 0;
        propCandidates.push({
          player: p,
          game,
          ev,
          rankScore: ev.stars * 18 + ev.projEv * 1.4 + l5Boost
        });
      }
    }

    propCandidates.sort((a, b) => b.rankScore - a.rankScore);

    // Ensure variety (max 2 picks per player in the feed)
    const perPlayer = {};
    for (const c of propCandidates) {
      perPlayer[c.player.id] = (perPlayer[c.player.id] || 0) + 1;
      if (perPlayer[c.player.id] > 2) continue;

      const sideWord = c.ev.side === 'under' ? 'Under' : 'Over';
      const mLabel = MARKETS[c.ev.market].label;
      const legId = `prop_${c.player.id}_${c.ev.market}_${c.ev.side}_${c.ev.line}`;

      let signalIcon = 'award';
      let signalTitle = 'Model Edge';
      let signalBadge = `${c.ev.stars}.0 / ${c.ev.grade}`;
      let signalTone = 'text-[#F5B731]';
      let rationale = `Model projects ${c.ev.proj.toFixed(1)} (${c.ev.diff >= 0 ? '+' : ''}${c.ev.diff.toFixed(1)} vs ${c.ev.line}) with ${c.ev.coverProb}% cover prob and ${c.ev.projEv > 0 ? '+' : ''}${c.ev.projEv.toFixed(1)}% EV.`;

      if (c.ev.hitRates?.l5 && c.ev.hitRates.l5.hits >= 4) {
        signalIcon = 'flame';
        signalTitle = 'Hot L5 Streak';
        signalBadge = `${c.ev.hitRates.l5.hits}/${c.ev.hitRates.l5.total}`;
        signalTone = 'text-[#FF7A2F]';
        rationale = `Cleared ${sideWord} ${c.ev.line} ${mLabel} in ${c.ev.hitRates.l5.hits} of last ${c.ev.hitRates.l5.total} games. Model projects ${c.ev.proj.toFixed(1)} (${c.ev.coverProb}% cover est.).`;
      } else if (c.ev.projEv >= 8) {
        signalIcon = 'bolt';
        signalTitle = 'High +EV Play';
        signalBadge = `+${c.ev.projEv.toFixed(1)}% EV`;
        signalTone = 'text-[#2DC47D]';
      }

      cards.push({
        kind: 'prop',
        score: c.rankScore,
        legId,
        player: c.player,
        game: c.game,
        ev: c.ev,
        title: `${c.player.name}, ${sideWord} ${c.ev.line} ${mLabel}`,
        subtitle: c.game
          ? `${c.game.away.abbr} at ${c.game.home.abbr} • ${getShortGameClock(c.game)}${c.game.odds?.overUnder ? ` • O/U ${c.game.odds.overUnder}` : ''}`
          : `${c.player.team} • ${c.player.pos} • ${c.player.gp} GP`,
        chipLabel: `${c.ev.side === 'under' ? 'U' : 'O'} ${c.ev.line} ${mLabel} (${c.ev.oddsFormatted})`,
        chipSub: `${c.ev.coverProb}%`,
        signalIcon,
        signalTitle,
        signalBadge,
        signalTone,
        rationale
      });

      if (cards.length >= 24) break;
    }
  }

  return cards.sort((a, b) => b.score - a.score);
}

export function renderPicksForYou(state) {
  const listEl = document.getElementById('picksForYouList');
  const countBadge = document.getElementById('picksCountBadge');
  const moreBtn = document.getElementById('picksLoadMoreBtn');
  if (!listEl) return;

  if (!state.players.length && !state.games.length) {
    return; // keep shimmer skeletons
  }

  const allCards = buildPicksForYouFeed(state);
  const shownCount = state.picksLimit || 8;
  const visible = allCards.slice(0, shownCount);

  if (countBadge) countBadge.textContent = `${allCards.length} Live Edges`;
  const slateInfo = document.getElementById('picksSlateInfo');
  if (slateInfo) {
    slateInfo.textContent = state.games.length
      ? `${state.games.length} Games Today • All Unlocked Free`
      : 'Full NBA League • All Unlocked Free';
  }

  if (visible.length === 0) {
    listEl.innerHTML = `<div class="p-8 rounded-2xl bg-[#18243A] border border-white/10 text-center text-sm text-slate-400">No picks available for this market on the current slate. Switch filter to <strong>All Markets</strong> or change the Slate date.</div>`;
    if (moreBtn) moreBtn.classList.add('hidden');
    return;
  }

  listEl.innerHTML = visible.map((c, idx) => {
    const inSlip = state.slip.some((l) => l.id === c.legId);

    let leftTileHtml = '';
    let toggleAttr = '';
    if (c.kind === 'game') {
      const awayC = getTeamColor(c.game.away.abbr).primary;
      const homeC = getTeamColor(c.game.home.abbr).primary;
      leftTileHtml = `
        <div class="w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] self-start shrink-0 rounded-xl overflow-hidden flex flex-col border border-white/10 shadow-inner">
          <div class="h-1/2 flex items-center justify-center p-1" style="background:${awayC}">
            ${renderTeamLogoHtml(c.game.away.logo, c.game.away.abbr, 'w-7 h-7 sm:w-8 sm:h-8')}
          </div>
          <div class="h-px bg-black/45"></div>
          <div class="h-1/2 flex items-center justify-center p-1" style="background:${homeC}">
            ${renderTeamLogoHtml(c.game.home.logo, c.game.home.abbr, 'w-7 h-7 sm:w-8 sm:h-8')}
          </div>
        </div>
      `;
      toggleAttr = `data-toggle-game="${esc(c.game.id)}|${esc(c.betType)}|${esc(c.side)}"`;
    } else {
      const tc = getTeamColor(c.player.team);
      leftTileHtml = `
        <button data-inspect-player="${esc(c.player.id)}"
          class="w-[76px] h-[76px] sm:w-[84px] sm:h-[84px] self-start shrink-0 rounded-xl overflow-hidden relative flex items-end justify-center border border-white/10 shadow-inner group"
          style="background:linear-gradient(155deg, ${tc.primary} 0%, #0D1626 100%)">
          <div class="absolute top-1 left-1 w-5 h-5 rounded-full bg-[#060D1A]/80 border border-white/15 flex items-center justify-center p-0.5 z-10">
            ${c.player.teamLogo ? renderTeamLogoHtml(c.player.teamLogo, c.player.team, 'w-3.5 h-3.5') : `<span class="text-[7px] font-black text-white/90">${esc(c.player.team)}</span>`}
          </div>
          ${c.player.headshot
            ? `<img src="${esc(c.player.headshot)}" alt="${esc(c.player.name)}" loading="lazy" class="w-full h-full object-cover object-top scale-[1.06] translate-y-1 transition-transform duration-300 group-hover:scale-[1.14]" onerror="this.style.display='none'" />`
            : `<span class="pb-5 font-display text-xl font-black text-white">${esc(getInitials(c.player.name))}</span>`}
        </button>
      `;
      toggleAttr = `data-toggle-prop="${esc(c.player.id)}|${esc(c.ev.market)}|${esc(c.ev.side)}|${c.ev.line}|0"`;
    }

    return `
      <article ${staggerAttr(idx)} class="bp-pick-card bp-card-reveal p-3 sm:p-4 flex flex-col sm:flex-row gap-3 sm:gap-4 items-stretch">
        <!-- Left Split Team/Player Visual Tile + Center Pick Info -->
        <div class="flex items-start gap-3 sm:gap-3.5 flex-1 min-w-0">
          ${leftTileHtml}
          <div class="flex flex-col justify-between min-w-0 flex-1 gap-2">
            <div>
              <div class="flex items-center gap-1.5 flex-wrap">
                ${c.kind === 'prop'
                  ? `<button data-inspect-player="${esc(c.player.id)}" class="text-[14px] sm:text-[15px] font-extrabold text-white hover:text-[#60A5FA] transition text-left leading-snug">${esc(c.title)}</button>${renderDarkInjuryPill(c.player.injury)}`
                  : `<span class="text-[14px] sm:text-[15px] font-extrabold text-white leading-snug">${esc(c.title)}</span>`}
              </div>
              <div class="text-[11px] sm:text-xs text-slate-400 mt-0.5 truncate">${esc(c.subtitle)}</div>
            </div>

            <div class="flex items-center gap-2 flex-wrap">
              <button ${toggleAttr}
                class="bp-odds-chip whitespace-nowrap inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg text-[11px] sm:text-xs font-extrabold num-tab ${inSlip ? 'bp-odds-chip-active' : ''}">
                <span class="hidden sm:inline-block px-1 py-0.2 rounded bg-white/10 text-[9px] font-black tracking-wide text-blue-300">${esc(c.chipSub)}</span>
                <span>${esc(c.chipLabel)}</span>
                ${inSlip ? icon('check', 'w-3.5 h-3.5 bp-check-in') : icon('plus', 'w-3.5 h-3.5 opacity-80')}
              </button>
              ${c.kind === 'prop'
                ? `<button data-inspect-player="${esc(c.player.id)}" class="hidden sm:inline-flex group items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-white transition"><span>Analyze</span>${icon('arrowRight', 'w-3 h-3 transition-transform group-hover:translate-x-0.5')}</button>`
                : `<button data-jump-tab="odds" class="hidden sm:inline-flex group items-center gap-1 text-[11px] font-bold text-slate-400 hover:text-white transition"><span>Full Odds</span>${icon('arrowRight', 'w-3 h-3 transition-transform group-hover:translate-x-0.5')}</button>`}
            </div>
          </div>
        </div>

        <!-- Right Divider + Signal / Streak / Rationale Column -->
        <div class="sm:w-[245px] lg:w-[260px] shrink-0 pt-2.5 sm:pt-0 sm:pl-4 border-t sm:border-t-0 sm:border-l border-white/[0.08] flex flex-col justify-center gap-1.5">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 text-xs font-extrabold text-slate-100">
              <span class="${c.signalTone}">${icon(c.signalIcon, 'w-3.5 h-3.5')}</span>
              <span>${esc(c.signalTitle)}</span>
            </div>
            <span class="text-xs font-black num-tab ${c.signalTone}">${esc(c.signalBadge)}</span>
          </div>
          <p class="text-[11.5px] text-slate-400 leading-relaxed line-clamp-2">${esc(c.rationale)}</p>
        </div>
      </article>
    `;
  }).join('');

  if (moreBtn) {
    if (allCards.length > shownCount) {
      moreBtn.classList.remove('hidden');
      moreBtn.textContent = `View More Live Picks (${allCards.length - shownCount} remaining)`;
    } else {
      moreBtn.classList.add('hidden');
    }
  }
}

export function renderToolsCarousel(state) {
  const container = document.getElementById('toolsCarouselCard');
  if (!container) return;
  const idx = ((state.toolCarouselIndex % TOOLS_SHOWCASE.length) + TOOLS_SHOWCASE.length) % TOOLS_SHOWCASE.length;
  const tool = TOOLS_SHOWCASE[idx];

  container.innerHTML = `
    <button data-jump-tab="${tool.id}"
      class="bp-tool-swap w-full rounded-xl overflow-hidden border border-white/10 hover:border-[#247CFF]/60 p-5 text-center transition-all group relative"
      style="background:${tool.gradient}">
      <div class="w-12 h-12 rounded-2xl ${tool.iconBg} flex items-center justify-center mx-auto mb-3 shadow-lg group-hover:scale-110 transition-transform">
        <svg class="w-6 h-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${tool.iconSvg}</svg>
      </div>
      <div class="font-display italic font-black text-2xl text-white tracking-wide leading-none">${esc(tool.title)}</div>
      <p class="text-[11.5px] text-slate-300 mt-2 leading-snug">${esc(tool.subtitle)}</p>
      <div class="mt-3 inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#60A5FA] group-hover:text-white transition">
        <span>Open Tool</span>
        ${icon('arrowRight', 'w-3 h-3 transition-transform group-hover:translate-x-0.5')}
      </div>
      <div class="mt-3 flex items-center justify-center gap-1.5">
        ${TOOLS_SHOWCASE.map((t, i) => `<span class="h-1 rounded-full transition-all ${i === idx ? 'w-5 bg-white' : 'w-1.5 bg-white/30'}"></span>`).join('')}
      </div>
    </button>
  `;
}

export function populateSelectors(state) {
  const teamSel = document.getElementById('teamFilterSelect');
  if (teamSel) {
    const teams = [...new Set(state.players.map((p) => p.team))].sort();
    teamSel.innerHTML = `<option value="ALL">All Teams (${teams.length})</option>` +
      teams.map((t) => `<option value="${esc(t)}" ${t === state.teamFilter ? 'selected' : ''}>${esc(t)} — ${esc(TEAM_NAMES[t] || t)}</option>`).join('');
  }

  const anaPlayerSel = document.getElementById('analyzerPlayerSelect');
  if (anaPlayerSel) {
    anaPlayerSel.innerHTML = state.players
      .map((p) => `<option value="${esc(p.id)}" ${p.id === state.analyzerPlayerId ? 'selected' : ''}>${esc(p.name)} (${esc(p.team)})</option>`)
      .join('');
  }

  const anaMarketSel = document.getElementById('analyzerMarketSelect');
  if (anaMarketSel) {
    anaMarketSel.innerHTML = MARKET_LIST
      .map((m) => `<option value="${m}" ${m === state.analyzerMarket ? 'selected' : ''}>${esc(MARKETS[m].full)} (${esc(MARKETS[m].label)})</option>`)
      .join('');
  }
}

export function renderCheatSheet(state) {
  const meta = MARKETS[state.market] || MARKETS.pts;

  const pillsEl = document.getElementById('marketPills');
  if (pillsEl) {
    pillsEl.innerHTML = MARKET_LIST.map((m) => {
      const active = m === state.market;
      return `<button data-market="${m}" class="px-2.5 py-1.5 rounded-lg text-xs font-bold transition ${active ? 'bg-[#247CFF] text-white shadow-sm shadow-blue-500/30' : 'bg-[#18243A] text-slate-300 border border-white/[0.07] hover:bg-[#1E2D47] hover:text-white'}">${esc(MARKETS[m].label)}</button>`;
    }).join('');
  }

  document.querySelectorAll('.line-mode-btn').forEach((btn) => {
    const active = btn.dataset.lineMode === state.lineMode;
    btn.className = active
      ? 'line-mode-btn px-2.5 py-1 rounded-md bg-[#247CFF] text-white transition'
      : 'line-mode-btn px-2.5 py-1 rounded-md text-slate-400 hover:text-white transition';
  });

  const altBar = document.getElementById('altLineControlBar');
  if (altBar) {
    altBar.classList.toggle('hidden', state.lineMode !== 'alt');
    altBar.classList.toggle('flex', state.lineMode === 'alt');
  }
  const slider = document.getElementById('altLineSlider');
  if (slider) {
    slider.min = meta.min;
    slider.max = meta.max;
    slider.step = meta.step;
    slider.value = state.altLine;
  }
  const altBadge = document.getElementById('altLineBadge');
  if (altBadge) altBadge.textContent = `${state.altLine}+ ${meta.label}`;

  const presetsEl = document.getElementById('altPresetChips');
  if (presetsEl) {
    presetsEl.innerHTML = ALT_PRESETS.map((pr) => {
      const active = state.lineMode === 'alt' && pr.market === state.market && pr.line === state.altLine;
      return `<button data-alt-preset="${pr.market}:${pr.line}" class="px-2 py-1 rounded-md text-[11px] font-bold border transition ${active ? 'bg-[#247CFF] text-white border-[#60A5FA]' : 'bg-[#18243A] text-slate-300 border-white/10 hover:border-[#247CFF]'}">${esc(pr.label)}</button>`;
    }).join('');
  }

  const slateDot = document.getElementById('slateToggleDot');
  const slateBtn = document.getElementById('slateOnlyToggle');
  if (slateBtn && slateDot) {
    slateBtn.className = state.slateOnly
      ? 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-[#247CFF] bg-[#247CFF]/15 text-[#60A5FA] transition'
      : 'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border border-white/10 bg-[#18243A] text-slate-300 hover:border-[#247CFF] transition';
    slateDot.className = state.slateOnly ? 'w-2 h-2 rounded-full bg-[#247CFF]' : 'w-2 h-2 rounded-full bg-slate-500';
  }

  const activeTeams = new Set((state.games || []).flatMap((g) => [g.away.abbr, g.home.abbr]));
  const q = state.search.trim().toLowerCase();
  let rows = state.players.map((p) => {
    const game = findGameForTeam(state.games, p.team);
    let ev;
    if (state.lineMode === 'alt') {
      const side = state.sideFilter === 'under' ? 'under' : 'over';
      ev = evaluateProp(p, state.market, state.altLine, side, game, { isAlt: true });
    } else if (state.sideFilter === 'over' || state.sideFilter === 'under') {
      const line = Math.max(0.5, Math.floor(getStatValue(p, state.market)) + 0.5);
      ev = evaluateProp(p, state.market, line, state.sideFilter, game, { isAlt: false });
    } else {
      ev = evaluateBestConsensusSide(p, state.market, game);
    }

    const legId = `prop_${p.id}_${ev.market}_${ev.side}_${ev.line}`;
    const matchupText = game
      ? `${game.away.abbr} @ ${game.home.abbr} • ${getShortGameClock(game)}`
      : `${p.team} • ${p.gp} GP`;
    const gameTotal = game?.odds?.overUnder ? `O/U ${game.odds.overUnder}` : '';

    return { player: p, game, ev, legId, matchupText, gameTotal, onSlate: Boolean(game) };
  });

  if (state.slateOnly && activeTeams.size > 0) rows = rows.filter((r) => r.onSlate);
  if (q) {
    rows = rows.filter((r) =>
      r.player.name.toLowerCase().includes(q) ||
      r.player.team.toLowerCase().includes(q) ||
      r.matchupText.toLowerCase().includes(q)
    );
  }
  if (state.teamFilter !== 'ALL') rows = rows.filter((r) => r.player.team === state.teamFilter);

  document.getElementById('kpiFiveStar').textContent = rows.filter((r) => r.ev.stars === 5).length;
  document.getElementById('kpiPlusEv').textContent = rows.filter((r) => r.ev.projEv > 0).length;

  rows = rows.filter((r) => r.ev.stars >= state.minStar);
  rows.sort((a, b) => {
    if (state.sortBy === 'ev') return b.ev.projEv - a.ev.projEv || b.ev.coverProb - a.ev.coverProb;
    if (state.sortBy === 'cover') return b.ev.coverProb - a.ev.coverProb || b.ev.diff - a.ev.diff;
    if (state.sortBy === 'diff') return b.ev.diff - a.ev.diff;
    if (state.sortBy === 'proj') return b.ev.proj - a.ev.proj;
    return b.ev.stars - a.ev.stars || b.ev.projEv - a.ev.projEv || b.ev.coverProb - a.ev.coverProb;
  });

  document.getElementById('kpiBoardSize').textContent = rows.length;

  const tbody = document.getElementById('cheatSheetBody');
  const emptyEl = document.getElementById('cheatSheetEmpty');
  if (rows.length === 0) {
    tbody.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }
  emptyEl.classList.add('hidden');

  tbody.innerHTML = rows.map((r) => {
    const inSlip = state.slip.some((l) => l.id === r.legId);
    const diffPos = r.ev.diff >= 0;
    const evPos = r.ev.projEv > 0;
    const probBarColor = r.ev.coverProb >= 70 ? 'bg-[#2DC47D]' : r.ev.coverProb >= 55 ? 'bg-[#247CFF]' : r.ev.coverProb >= 45 ? 'bg-[#F5B731]' : 'bg-[#F43F5E]';
    const sideBadgeCls = r.ev.side === 'under'
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
      : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35';
    const lineDisplay = state.lineMode === 'alt' && r.ev.side === 'over' && Number.isInteger(r.ev.line)
      ? `${r.ev.line}+`
      : `${r.ev.side === 'under' ? 'U' : 'O'} ${r.ev.line}`;

    return `
      <tr class="hover:bg-[#18243A]/85 transition ${r.player.injury?.status === 'Out' ? 'opacity-60' : ''}">
        <td class="bp-sticky-col py-2.5 pl-3 sm:pl-4 pr-2 max-w-[185px] sm:max-w-none">
          <div class="flex items-center gap-2.5">
            ${renderAvatarHtml(r.player, 'w-9 h-9')}
            <div class="min-w-0">
              <div class="flex items-center gap-1.5 flex-wrap">
                <button data-inspect-player="${esc(r.player.id)}" class="font-bold text-white hover:text-[#60A5FA] text-left truncate transition">
                  ${esc(r.player.name)}
                </button>
                <span class="text-[10px] font-bold text-slate-400">${esc(r.player.pos)}</span>
                ${renderDarkInjuryPill(r.player.injury)}
              </div>
              <div class="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5 truncate">
                ${r.player.teamLogo ? renderTeamLogoHtml(r.player.teamLogo, r.player.team, 'w-3.5 h-3.5') : ''}
                <span>${esc(r.matchupText)}</span>
                ${r.gameTotal ? `<span class="text-[10px] font-semibold text-slate-500">• ${esc(r.gameTotal)}</span>` : ''}
              </div>
            </div>
          </div>
        </td>
        <td class="py-2.5 px-2 whitespace-nowrap">
          <div class="inline-flex flex-col items-start gap-0.5">
            <span class="px-2 py-0.5 rounded border text-xs font-extrabold ${sideBadgeCls}">${esc(lineDisplay)} ${esc(meta.label)}</span>
            <span class="text-[11px] font-bold text-slate-400 pl-0.5">${esc(r.ev.oddsFormatted)}</span>
          </div>
        </td>
        <td class="py-2.5 px-2 text-right font-extrabold text-white whitespace-nowrap">${r.ev.proj.toFixed(1)}</td>
        <td class="py-2.5 px-2 text-right font-bold whitespace-nowrap ${diffPos ? 'text-[#2DC47D]' : 'text-[#F43F5E]'}">
          ${diffPos ? '+' : ''}${r.ev.diff.toFixed(1)}
        </td>
        <td class="py-2.5 px-2 text-center whitespace-nowrap">
          ${renderL5Dots(r.ev.hitRates, r.player.espnId, r.player.id)}
        </td>
        <td class="py-2.5 px-2">
          <div class="flex flex-col items-center">
            <span class="text-xs font-extrabold text-slate-100">${r.ev.coverProb}%</span>
            <div class="w-14 h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
              <div class="h-full ${probBarColor}" style="width:${r.ev.coverProb}%"></div>
            </div>
          </div>
        </td>
        <td class="py-2.5 px-2 text-center whitespace-nowrap">
          <span class="px-2 py-0.5 rounded-full text-[11px] font-bold ${evPos ? 'bg-emerald-500/15 text-[#2DC47D] border border-emerald-500/30' : 'bg-white/5 text-slate-400'}">
            ${r.ev.projEv > 0 ? '+' : ''}${r.ev.projEv.toFixed(1)}%
          </span>
        </td>
        <td class="py-2.5 px-2 text-center whitespace-nowrap">
          <div class="flex flex-col items-center gap-0.5">
            ${renderStarsHtml(r.ev.stars)}
            <span class="px-1.5 py-0.2 rounded text-[9px] font-black ${gradePillClass(r.ev.grade)}">${esc(r.ev.grade)}</span>
          </div>
        </td>
        <td class="py-2.5 pl-2 pr-4 text-right whitespace-nowrap">
          <button data-toggle-prop="${esc(r.player.id)}|${esc(r.ev.market)}|${esc(r.ev.side)}|${r.ev.line}|${r.ev.isAlt ? 1 : 0}"
            class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-extrabold transition ${inSlip ? 'bg-[#247CFF] text-white shadow-sm shadow-blue-500/40' : 'bg-[#2DC47D] hover:bg-emerald-500 text-[#06131C]'}">
            ${inSlip ? `${icon('check', 'w-3.5 h-3.5 bp-check-in')}<span>Added</span>` : `${icon('plus', 'w-3.5 h-3.5')}<span>Parlay</span>`}
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

export function renderOdds(state) {
  const tbody = document.getElementById('oddsTableBody');
  const emptyEl = document.getElementById('oddsEmptyState');
  if (!tbody || !emptyEl) return;

  if (!state.games || state.games.length === 0) {
    tbody.innerHTML = '';
    emptyEl.classList.remove('hidden');
    return;
  }
  emptyEl.classList.add('hidden');

  const isLegActive = (id) => state.slip.some((l) => l.id === id);
  const moveBadge = (openVal, closeVal) =>
    openVal && closeVal && openVal !== closeVal
      ? `<span class="text-[9px] text-slate-400 font-semibold">Open ${esc(openVal)}</span>`
      : '';

  tbody.innerHTML = state.games.map((g, idx) => {
    const o = g.odds;
    const isPre = g.state === 'pre';
    const isLive = g.isLive;
    const clock = getShortGameClock(g);

    const spreadCell = o && (o.awaySpread || o.homeSpread)
      ? `
        <div class="flex flex-col gap-1.5">
          <button data-toggle-game="${esc(g.id)}|spread|away" class="bp-odds-chip w-full px-2.5 py-1.5 rounded-lg flex flex-col items-center ${isLegActive(`game_${g.id}_spread_away`) ? 'bp-odds-chip-active' : ''}">
            <span class="text-xs font-extrabold">${esc(o.awaySpread || '—')}</span>
            <span class="text-[10px] font-semibold text-slate-400">${esc(o.awaySpreadOdds || '-110')}</span>
            ${moveBadge(o.awaySpreadOpen, o.awaySpread)}
          </button>
          <button data-toggle-game="${esc(g.id)}|spread|home" class="bp-odds-chip w-full px-2.5 py-1.5 rounded-lg flex flex-col items-center ${isLegActive(`game_${g.id}_spread_home`) ? 'bp-odds-chip-active' : ''}">
            <span class="text-xs font-extrabold">${esc(o.homeSpread || '—')}</span>
            <span class="text-[10px] font-semibold text-slate-400">${esc(o.homeSpreadOdds || '-110')}</span>
            ${moveBadge(o.homeSpreadOpen, o.homeSpread)}
          </button>
        </div>
      `
      : '<div class="text-xs text-slate-500 text-center">Closed / N/A</div>';

    const totalCell = o && o.overUnder
      ? `
        <div class="flex flex-col gap-1.5">
          <button data-toggle-game="${esc(g.id)}|total|over" class="bp-odds-chip w-full px-2.5 py-1.5 rounded-lg flex flex-col items-center ${isLegActive(`game_${g.id}_total_over`) ? 'bp-odds-chip-active' : ''}">
            <span class="text-xs font-extrabold">O ${o.overUnder}</span>
            <span class="text-[10px] font-semibold text-slate-400">${esc(o.overOdds || '-110')}</span>
            ${moveBadge(o.totalOpen, o.overLine)}
          </button>
          <button data-toggle-game="${esc(g.id)}|total|under" class="bp-odds-chip w-full px-2.5 py-1.5 rounded-lg flex flex-col items-center ${isLegActive(`game_${g.id}_total_under`) ? 'bp-odds-chip-active' : ''}">
            <span class="text-xs font-extrabold">U ${o.overUnder}</span>
            <span class="text-[10px] font-semibold text-slate-400">${esc(o.underOdds || '-110')}</span>
          </button>
        </div>
      `
      : '<div class="text-xs text-slate-500 text-center">Closed / N/A</div>';

    const mlCell = o && (o.awayML || o.homeML)
      ? `
        <div class="flex flex-col gap-1.5">
          <button data-toggle-game="${esc(g.id)}|ml|away" class="bp-odds-chip w-full px-2.5 py-1.5 rounded-lg flex flex-col items-center ${isLegActive(`game_${g.id}_ml_away`) ? 'bp-odds-chip-active' : ''}">
            <span class="text-xs font-extrabold">${esc(o.awayML || '—')}</span>
            ${moveBadge(o.awayMLOpen, o.awayML)}
          </button>
          <button data-toggle-game="${esc(g.id)}|ml|home" class="bp-odds-chip w-full px-2.5 py-1.5 rounded-lg flex flex-col items-center ${isLegActive(`game_${g.id}_ml_home`) ? 'bp-odds-chip-active' : ''}">
            <span class="text-xs font-extrabold">${esc(o.homeML || '—')}</span>
            ${moveBadge(o.homeMLOpen, o.homeML)}
          </button>
        </div>
      `
      : '<div class="text-xs text-slate-500 text-center">Closed / N/A</div>';

    return `
      <tr ${staggerAttr(idx)} class="bp-card-reveal hover:bg-[#18243A]/60 transition">
        <td class="py-3 pl-4 pr-2 align-middle">
          <div class="flex items-center gap-2 mb-2">
            <span class="px-2 py-0.5 rounded text-[10px] font-extrabold ${isLive ? 'bg-emerald-500/20 text-[#2DC47D]' : 'bg-white/10 text-slate-300'}">${esc(clock)}</span>
            ${o?.provider ? `<span class="text-[10px] font-bold text-slate-400">${esc(o.provider)}</span>` : ''}
          </div>
          <div class="space-y-2.5">
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-2.5 min-w-0">
                ${renderTeamLogoHtml(g.away.logo, g.away.abbr, 'w-6 h-6')}
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-white truncate">${esc(g.away.shortName)}</div>
                  <div class="text-[10px] text-slate-400">${esc(g.away.abbr)}${g.away.record ? ` • ${esc(g.away.record)}` : ''}</div>
                </div>
              </div>
              <span class="font-display text-xl font-black text-white">${isPre ? '' : g.away.score}</span>
            </div>
            <div class="flex items-center justify-between gap-3">
              <div class="flex items-center gap-2.5 min-w-0">
                ${renderTeamLogoHtml(g.home.logo, g.home.abbr, 'w-6 h-6')}
                <div class="min-w-0">
                  <div class="text-xs font-extrabold text-white truncate">${esc(g.home.shortName)}</div>
                  <div class="text-[10px] text-slate-400">${esc(g.home.abbr)}${g.home.record ? ` • ${esc(g.home.record)}` : ''}</div>
                </div>
              </div>
              <span class="font-display text-xl font-black text-white">${isPre ? '' : g.home.score}</span>
            </div>
          </div>
        </td>
        <td class="py-3 px-2 align-middle min-w-[110px]">${spreadCell}</td>
        <td class="py-3 px-2 align-middle min-w-[110px]">${totalCell}</td>
        <td class="py-3 px-2 align-middle min-w-[100px]">${mlCell}</td>
        <td class="py-3 pl-2 pr-4 align-middle text-right whitespace-nowrap">
          <div class="flex flex-col items-end gap-1.5">
            <button data-jump-team="${esc(g.away.abbr)}" class="inline-flex items-center gap-1 text-[11px] font-bold text-[#60A5FA] hover:text-white transition"><span>${esc(g.away.abbr)} Props</span>${icon('arrowRight', 'w-3 h-3')}</button>
            <button data-jump-team="${esc(g.home.abbr)}" class="inline-flex items-center gap-1 text-[11px] font-bold text-[#60A5FA] hover:text-white transition"><span>${esc(g.home.abbr)} Props</span>${icon('arrowRight', 'w-3 h-3')}</button>
          </div>
        </td>
      </tr>
    `;
  }).join('');
}

export function renderWizard(state) {
  const grid = document.getElementById('wizardLegsGrid');
  if (!grid) return;

  const markets = state.wizardBoardMarket === 'ALL'
    ? ['pts', 'reb', 'ast', 'tpm', 'pra']
    : [state.wizardBoardMarket];

  const activeTeams = new Set((state.games || []).flatMap((g) => [g.away.abbr, g.home.abbr]));
  let pool = state.players.filter((p) => getInjuryShortTag(p.injury?.status) !== 'OUT');
  const slatePool = pool.filter((p) => activeTeams.has(p.team));
  if (slatePool.length >= 6) pool = slatePool;

  const picks = [];
  for (const p of pool) {
    const game = findGameForTeam(state.games, p.team);
    for (const m of markets) {
      const ev = evaluateBestConsensusSide(p, m, game);
      if (ev.stars >= 3) picks.push({ player: p, game, ev });
    }
  }
  picks.sort((a, b) => b.ev.stars - a.ev.stars || b.ev.projEv - a.ev.projEv || b.ev.coverProb - a.ev.coverProb);

  grid.innerHTML = picks.slice(0, 14).map(({ player, game, ev }, idx) => {
    const legId = `prop_${player.id}_${ev.market}_${ev.side}_${ev.line}`;
    const inSlip = state.slip.some((l) => l.id === legId);
    const sideText = ev.side === 'under' ? 'Under' : 'Over';
    const mLabel = MARKETS[ev.market].label;

    return `
      <div ${staggerAttr(idx)} class="bp-pick-card bp-card-reveal p-3.5 flex items-center justify-between gap-3">
        <div class="flex items-center gap-3 min-w-0">
          ${renderAvatarHtml(player, 'w-10 h-10')}
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <button data-inspect-player="${esc(player.id)}" class="font-extrabold text-sm text-white hover:text-[#60A5FA] truncate transition">${esc(player.name)}</button>
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/10 text-slate-300">${esc(player.team)}</span>
              ${renderDarkInjuryPill(player.injury)}
            </div>
            <div class="mt-1 flex items-center gap-2 flex-wrap num-tab">
              <span class="px-2 py-0.5 rounded border text-xs font-extrabold ${ev.side === 'under' ? 'bg-rose-500/15 text-rose-300 border-rose-500/35' : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'}">
                ${sideText} ${ev.line} ${esc(mLabel)} (${esc(ev.oddsFormatted)})
              </span>
              <span class="text-[11px] text-slate-400">Proj <strong class="text-white">${ev.proj.toFixed(1)}</strong></span>
            </div>
            <div class="mt-1.5 flex items-center gap-2 num-tab">
              ${renderStarsHtml(ev.stars)}
              <span class="px-1.5 py-0.2 rounded text-[9px] font-black ${gradePillClass(ev.grade)}">${esc(ev.grade)}</span>
              <span class="text-[11px] font-bold text-[#2DC47D]">${ev.projEv > 0 ? '+' : ''}${ev.projEv.toFixed(1)}% EV</span>
              ${game ? `<span class="text-[10px] text-slate-500">• ${esc(game.shortName)}</span>` : ''}
            </div>
          </div>
        </div>
        <button data-toggle-prop="${esc(player.id)}|${esc(ev.market)}|${esc(ev.side)}|${ev.line}|0"
          class="shrink-0 inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-extrabold transition ${inSlip ? 'bg-[#247CFF] text-white' : 'bg-[#2DC47D] hover:bg-emerald-500 text-[#06131C]'}">
          ${inSlip ? `${icon('check', 'w-3.5 h-3.5 bp-check-in')}<span>In Slip</span>` : `${icon('plus', 'w-3.5 h-3.5')}<span>Leg</span>`}
        </button>
      </div>
    `;
  }).join('') || '<div class="col-span-full py-8 text-center text-sm text-slate-400">No high-value props found in this market yet.</div>';
}

export function renderAnalyzer(state) {
  const player = state.players.find((p) => p.id === state.analyzerPlayerId) || state.players[0];
  if (!player) return;

  const market = state.analyzerMarket;
  const meta = MARKETS[market] || MARKETS.pts;
  const game = findGameForTeam(state.games, player.team);
  const line = state.analyzerLine;
  const side = state.analyzerSide;
  const isAlt = Math.abs(line - (Math.floor(getStatValue(player, market)) + 0.5)) >= 1;
  const ev = evaluateProp(player, market, line, side, game, { isAlt });
  const tc = getTeamColor(player.team);

  const pSel = document.getElementById('analyzerPlayerSelect');
  if (pSel && pSel.value !== player.id) pSel.value = player.id;
  const mSel = document.getElementById('analyzerMarketSelect');
  if (mSel && mSel.value !== market) mSel.value = market;

  const heroEl = document.getElementById('analyzerHero');
  if (heroEl) {
    heroEl.innerHTML = `
      <div class="rounded-2xl text-white p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-white/10"
        style="background:linear-gradient(125deg, ${tc.primary}CC 0%, #0E1729 68%, #0B1220 100%)">
        <div class="flex items-center gap-3.5 min-w-0">
          ${renderAvatarHtml(player, 'w-16 h-16')}
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              ${player.teamLogo ? renderTeamLogoHtml(player.teamLogo, player.team, 'w-5 h-5') : ''}
              <span class="px-2 py-0.5 rounded bg-black/40 border border-white/20 text-white text-[10px] font-black">${esc(player.team)}</span>
              <span class="text-xs font-semibold text-slate-200">${esc(player.pos)} • ${esc(player.extra)}</span>
              ${renderDarkInjuryPill(player.injury)}
            </div>
            <h3 class="font-display italic uppercase text-3xl font-black tracking-wide leading-none mt-1.5 truncate">${esc(player.name)}</h3>
            <div class="text-xs text-slate-300 mt-1">
              ${game ? `Matchup: ${esc(game.away.abbr)} @ ${esc(game.home.abbr)} • ${esc(getShortGameClock(game))}${game.odds?.overUnder ? ` • O/U ${game.odds.overUnder}` : ''}` : `${state.season ? esc(state.season) + ' ' : ''}NBA Season Profile`}
            </div>
          </div>
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 shrink-0 text-center num-tab">
          <div class="px-3 py-2 rounded-xl bg-black/35 border border-white/10 backdrop-blur-sm">
            <div class="text-[9px] font-bold uppercase text-slate-400">PPG</div>
            <div class="font-display text-2xl font-black leading-tight">${Number(player.ppg).toFixed(1)}</div>
          </div>
          <div class="px-3 py-2 rounded-xl bg-black/35 border border-white/10 backdrop-blur-sm">
            <div class="text-[9px] font-bold uppercase text-slate-400">RPG</div>
            <div class="font-display text-2xl font-black leading-tight">${Number(player.rpg).toFixed(1)}</div>
          </div>
          <div class="px-3 py-2 rounded-xl bg-black/35 border border-white/10 backdrop-blur-sm">
            <div class="text-[9px] font-bold uppercase text-slate-400">APG</div>
            <div class="font-display text-2xl font-black leading-tight">${Number(player.apg).toFixed(1)}</div>
          </div>
          <div class="px-3 py-2 rounded-xl bg-black/35 border border-white/10 backdrop-blur-sm">
            <div class="text-[9px] font-bold uppercase text-slate-400">PRA</div>
            <div class="font-display text-2xl font-black text-[#2DC47D] leading-tight">${getStatValue(player, 'pra').toFixed(1)}</div>
          </div>
        </div>
      </div>
      ${player.injury?.detail ? `<div class="mt-2.5 px-3 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs text-amber-200"><strong>${esc(player.injury.status)}:</strong> ${esc(player.injury.detail)}</div>` : ''}
    `;
  }

  document.querySelectorAll('.ana-side-btn').forEach((btn) => {
    const active = btn.dataset.anaSide === side;
    if (active) {
      btn.className = side === 'under'
        ? 'ana-side-btn px-2.5 py-1 rounded bg-[#F43F5E] text-white transition'
        : 'ana-side-btn px-2.5 py-1 rounded bg-[#2DC47D] text-[#06131C] transition';
    } else {
      btn.className = 'ana-side-btn px-2.5 py-1 rounded text-slate-400 hover:text-white transition';
    }
  });

  const lineDisplay = document.getElementById('anaLineDisplay');
  if (lineDisplay) lineDisplay.textContent = `${line} ${meta.label}`;

  const addBtn = document.getElementById('anaAddCurrentBtn');
  const currentLegId = `prop_${player.id}_${market}_${side}_${line}`;
  const inSlip = state.slip.some((l) => l.id === currentLegId);
  if (addBtn) {
    addBtn.innerHTML = inSlip
      ? `${icon('check', 'w-3.5 h-3.5 bp-check-in')}<span>In Slip</span>`
      : `${icon('plus', 'w-3.5 h-3.5')}<span>Add to Slip</span>`;
    addBtn.className = inSlip
      ? 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#247CFF] text-white text-xs font-extrabold transition'
      : 'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2DC47D] hover:bg-emerald-500 text-[#06131C] text-xs font-extrabold transition';
  }

  const summaryEl = document.getElementById('anaModelSummary');
  if (summaryEl) {
    summaryEl.innerHTML = `
      <span class="font-bold text-white">Proj: ${ev.proj.toFixed(1)}</span>
      <span>•</span>
      <span class="font-bold ${ev.diff >= 0 ? 'text-[#2DC47D]' : 'text-[#F43F5E]'}">${ev.diff >= 0 ? '+' : ''}${ev.diff.toFixed(1)} diff</span>
      <span>•</span>
      <span class="font-bold text-slate-200">${ev.oddsFormatted}</span>
      <span>•</span>
      <span class="font-bold ${ev.projEv > 0 ? 'text-[#2DC47D]' : 'text-slate-400'}">${ev.projEv > 0 ? '+' : ''}${ev.projEv.toFixed(1)}% EV</span>
      <span>${renderStarsHtml(ev.stars)}</span>
    `;
  }

  const logs = Array.isArray(player.recentGames) ? player.recentGames : [];
  const hr = computeHitRates(logs, market, line, side);
  const hrEl = document.getElementById('analyzerHitRates');
  if (hrEl) {
    const cards = [
      { label: 'Last 5', data: hr?.l5 },
      { label: 'Last 10', data: hr?.l10 },
      { label: 'Last 15', data: hr?.l15 },
      { label: 'Loaded Log', data: hr?.all }
    ];
    hrEl.innerHTML = cards.map((c) => {
      if (!c.data || c.data.total === 0) {
        return `
          <div class="p-3 rounded-xl border border-white/[0.08] bg-[#0B1220] flex flex-col justify-center items-center text-center">
            <div class="text-[10px] font-bold uppercase text-slate-500">${c.label}</div>
            <div class="font-display text-2xl font-black text-slate-600 mt-1">—</div>
            <div class="text-[10px] text-slate-500">No data</div>
          </div>
        `;
      }
      const cls = c.data.pct >= 70 ? 'text-[#2DC47D]' : c.data.pct >= 50 ? 'text-[#60A5FA]' : 'text-[#F43F5E]';
      return `
        <div class="p-3 rounded-xl border border-white/[0.08] bg-[#0B1220] flex flex-col justify-center items-center text-center num-tab">
          <div class="text-[10px] font-bold uppercase text-slate-400">${c.label}</div>
          <div class="font-display text-3xl font-black ${cls} leading-none mt-1">${c.data.pct}%</div>
          <div class="text-[11px] font-bold text-slate-300 mt-0.5">${c.data.hits} / ${c.data.total} Hit</div>
        </div>
      `;
    }).join('');
  }

  const loadEl = document.getElementById('analyzerChartLoading');
  if (loadEl) loadEl.classList.toggle('hidden', !state.analyzerLoading);

  // Dark-Themed Chart.js canvas
  const canvas = document.getElementById('analyzerChartCanvas');
  if (canvas && window.Chart) {
    if (analyzerChart) analyzerChart.destroy();
    const chartTitle = document.getElementById('analyzerChartTitle');

    if (logs.length > 0) {
      const displayLogs = logs.slice(0, 15).reverse();
      const labels = displayLogs.map((g) => `${g.dateLabel || ''} ${g.matchup || g.opp || ''}`.trim());
      const values = displayLogs.map((g) => getGameStatValue(g, market));
      const isHit = (v) => (side === 'under' ? v < line : v > line);
      const colors = values.map((v) => (isHit(v) ? '#2DC47D' : '#F43F5E'));
      const lineData = values.map(() => line);

      if (chartTitle) {
        chartTitle.textContent = `${player.name} — Last ${displayLogs.length} Games (${meta.full}) vs ${side === 'under' ? 'Under' : 'Over'} ${line}`;
      }

      analyzerChart = new window.Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: {
          labels,
          datasets: [
            {
              type: 'bar',
              label: meta.label,
              data: values,
              backgroundColor: colors,
              borderRadius: 6,
              maxBarThickness: 36
            },
            {
              type: 'line',
              label: `Line (${line})`,
              data: lineData,
              borderColor: '#5DA3FF',
              borderWidth: 2,
              borderDash: [6, 4],
              pointRadius: 0,
              fill: false
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 480, easing: 'easeOutQuart' },
          plugins: {
            legend: { display: false },
            tooltip: {
              backgroundColor: '#0E1624',
              borderColor: 'rgba(255,255,255,0.15)',
              borderWidth: 1,
              titleColor: '#ffffff',
              bodyColor: '#cbd5e1'
            }
          },
          scales: {
            x: { ticks: { color: '#94A3B8', font: { size: 10 }, maxRotation: 35, minRotation: 0 }, grid: { display: false } },
            y: { beginAtZero: true, ticks: { color: '#94A3B8', font: { size: 11 } }, grid: { color: 'rgba(148,163,184,0.12)' } }
          }
        }
      });
    } else {
      if (chartTitle) chartTitle.textContent = `${player.name} — Alt-Line Cover Curve (${meta.label})`;
      const base = getStatValue(player, market);
      const offsets = [-3, -2, -1, 0, 1, 2];
      const labels = [];
      const values = [];
      const colors = [];
      offsets.forEach((off) => {
        const ln = Math.max(meta.min, Math.round((base + off * meta.waterStep) * 2) / 2);
        const e = evaluateProp(player, market, ln, side, game, { isAlt: true });
        labels.push(`${side === 'under' ? 'U' : 'O'} ${ln}`);
        values.push(e.coverProb);
        colors.push(e.coverProb >= 70 ? '#2DC47D' : e.coverProb >= 55 ? '#247CFF' : '#F5B731');
      });
      analyzerChart = new window.Chart(canvas.getContext('2d'), {
        type: 'bar',
        data: { labels, datasets: [{ label: 'Cover Prob %', data: values, backgroundColor: colors, borderRadius: 6 }] },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: { legend: { display: false } },
          scales: {
            x: { grid: { display: false }, ticks: { color: '#94A3B8' } },
            y: { beginAtZero: true, max: 100, grid: { color: 'rgba(148,163,184,0.12)' }, ticks: { color: '#94A3B8' } }
          }
        }
      });
    }
  }

  const ladderEl = document.getElementById('analyzerAltLadder');
  if (ladderEl) {
    const base = getStatValue(player, market);
    const offsets = side === 'under' ? [0, 1, 2, 3] : [-3, -2, -1, 0];
    ladderEl.innerHTML = offsets.map((off) => {
      const ln = Math.max(meta.min, Math.round((base + off * meta.waterStep) * 2) / 2);
      const e = evaluateProp(player, market, ln, side, game, { isAlt: true });
      const lid = `prop_${player.id}_${market}_${side}_${ln}`;
      const added = state.slip.some((l) => l.id === lid);
      const l10Text = e.hitRates?.l10 ? `L10: ${e.hitRates.l10.hits}/${e.hitRates.l10.total} (${e.hitRates.l10.pct}%)` : `Est ${e.coverProb}%`;
      const disp = side === 'under' ? `Under ${ln}` : `${Number.isInteger(ln) ? ln + '+' : 'Over ' + ln}`;
      return `
        <div class="p-3 rounded-xl border border-white/[0.08] bg-[#0B1220] flex flex-col justify-between gap-2 num-tab">
          <div>
            <div class="flex items-center justify-between gap-1">
              <span class="font-display text-lg font-black text-white">${esc(disp)} ${esc(meta.label)}</span>
              <span class="text-xs font-bold text-slate-400">${esc(e.oddsFormatted)}</span>
            </div>
            <div class="mt-0.5">${renderStarsHtml(e.stars)}</div>
            <div class="text-[11px] font-bold text-[#2DC47D] mt-1">${esc(l10Text)}</div>
          </div>
          <button data-toggle-prop="${esc(player.id)}|${esc(market)}|${esc(side)}|${ln}|1"
            class="w-full inline-flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-extrabold transition ${added ? 'bg-[#247CFF] text-white' : 'bg-[#18243A] hover:bg-[#2DC47D] hover:text-[#06131C] text-slate-200 border border-white/10'}">
            ${added ? `${icon('check', 'w-3.5 h-3.5 bp-check-in')}<span>In Slip</span>` : `${icon('plus', 'w-3.5 h-3.5')}<span>Add Leg</span>`}
          </button>
        </div>
      `;
    }).join('');
  }

  const glBody = document.getElementById('analyzerGamelogBody');
  if (glBody) {
    if (logs.length === 0) {
      glBody.innerHTML = `<tr><td colspan="10" class="py-6 text-center text-slate-400">${state.analyzerLoading ? 'Loading live ESPN game log...' : 'No recent game log available for this player.'}</td></tr>`;
    } else {
      glBody.innerHTML = logs.slice(0, 15).map((g) => {
        const val = getGameStatValue(g, market);
        const hit = side === 'under' ? val < line : val > line;
        const resCls = g.result === 'W' ? 'bg-emerald-500/15 text-[#2DC47D]' : g.result === 'L' ? 'bg-rose-500/15 text-[#F43F5E]' : 'bg-white/10 text-slate-300';
        return `
          <tr class="hover:bg-[#18243A]/70 transition">
            <td class="py-2 px-3 text-slate-400 whitespace-nowrap">${esc(g.dateLabel)}</td>
            <td class="py-2 px-2 font-bold text-slate-100 whitespace-nowrap">
              <div class="flex items-center gap-1.5">${renderTeamLogoHtml(g.oppLogo, g.opp, 'w-4 h-4')}${esc(g.matchup)}</div>
            </td>
            <td class="py-2 px-2 text-center whitespace-nowrap">
              <span class="px-1.5 py-0.5 rounded text-[10px] font-extrabold ${resCls}">${esc(g.result || '—')} ${esc(g.score || '')}</span>
            </td>
            <td class="py-2 px-2 text-right text-slate-400">${g.min}</td>
            <td class="py-2 px-2 text-right font-bold ${market === 'pts' ? (hit ? 'text-[#2DC47D]' : 'text-[#F43F5E]') : 'text-white'}">${g.pts}</td>
            <td class="py-2 px-2 text-right font-bold ${market === 'reb' ? (hit ? 'text-[#2DC47D]' : 'text-[#F43F5E]') : 'text-slate-300'}">${g.reb}</td>
            <td class="py-2 px-2 text-right font-bold ${market === 'ast' ? (hit ? 'text-[#2DC47D]' : 'text-[#F43F5E]') : 'text-slate-300'}">${g.ast}</td>
            <td class="py-2 px-2 text-right font-bold ${market === 'tpm' ? (hit ? 'text-[#2DC47D]' : 'text-[#F43F5E]') : 'text-slate-300'}">${g.tpm}</td>
            <td class="py-2 px-2 text-right font-bold ${market === 'stocks' ? (hit ? 'text-[#2DC47D]' : 'text-[#F43F5E]') : 'text-slate-300'}">${g.stocks}</td>
            <td class="py-2 px-3 text-right font-extrabold ${market === 'pra' ? (hit ? 'text-[#2DC47D]' : 'text-[#F43F5E]') : 'text-white'}">${g.pra}</td>
          </tr>
        `;
      }).join('');
    }
  }
}

export function renderMatchups(state) {
  document.querySelectorAll('.mfilter-btn').forEach((btn) => {
    const active = btn.dataset.mfilter === state.matchupFilter;
    btn.className = active
      ? 'mfilter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-[#247CFF] text-white'
      : 'mfilter-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-[#18243A] text-slate-300 hover:bg-[#1E2D47]';
  });

  const grid = document.getElementById('matchupsGrid');
  if (grid) {
    const games = (state.games || []).filter((g) => state.matchupFilter === 'ALL' || g.state === state.matchupFilter);
    if (games.length === 0) {
      grid.innerHTML = `<div class="col-span-full bp-surface p-8 text-center text-sm text-slate-400">No games match this filter for the selected date.</div>`;
    } else {
      grid.innerHTML = games.map((g, idx) => {
        const isLive = g.isLive;
        const isPre = g.state === 'pre';
        const clock = getShortGameClock(g);

        const renderLeaders = (leaders) => {
          if (!leaders || leaders.length === 0) {
            return '<div class="text-[11px] text-slate-500 italic">Leaders update live</div>';
          }
          return leaders.map((ld) => {
            const inner = ld.playerId
              ? `<button data-inspect-player="${esc(ld.playerId)}" class="font-bold text-slate-100 hover:text-[#60A5FA] truncate text-left transition">${esc(ld.name)}</button>`
              : `<span class="font-semibold text-slate-300 truncate">${esc(ld.name)}</span>`;
            return `
              <div class="flex items-center justify-between gap-2 text-[11px]">
                <div class="flex items-center gap-1 min-w-0">
                  <span class="px-1 py-0.2 rounded bg-white/10 text-[9px] font-black text-slate-300 shrink-0">${esc(ld.cat)}</span>
                  ${inner}
                </div>
                <span class="font-extrabold text-white shrink-0 num-tab">${esc(ld.val)}</span>
              </div>
            `;
          }).join('');
        };

        return `
          <div ${staggerAttr(idx)} class="bp-surface bp-card-reveal overflow-hidden flex flex-col">
            <div class="px-4 py-2 bg-[#0B1220] border-b border-white/[0.07] flex items-center justify-between text-xs gap-2">
              <span class="font-extrabold ${isLive ? 'text-[#2DC47D]' : 'text-slate-300'}">${esc(clock)}${g.broadcast ? ` • ${esc(g.broadcast)}` : ''}</span>
              ${g.odds?.details ? `<span class="px-2 py-0.5 rounded bg-[#18243A] border border-white/10 text-[10px] font-bold text-[#F5B731]">${esc(g.odds.details)}${g.odds.overUnder ? ` • O/U ${g.odds.overUnder}` : ''}</span>` : `<span class="text-[10px] text-slate-500 truncate">${esc(g.venue)}</span>`}
            </div>
            <div class="p-4 space-y-3 flex-1">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2.5 min-w-0">
                  ${renderTeamLogoHtml(g.away.logo, g.away.abbr, 'w-7 h-7')}
                  <div class="min-w-0">
                    <div class="font-extrabold text-sm text-white truncate">${esc(g.away.name)}</div>
                    <div class="text-[11px] text-slate-400">${esc(g.away.abbr)}${g.away.record ? ` (${esc(g.away.record)})` : ''}</div>
                  </div>
                </div>
                <span class="font-display text-2xl font-black text-white num-tab">${isPre ? '' : g.away.score}</span>
              </div>
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-2.5 min-w-0">
                  ${renderTeamLogoHtml(g.home.logo, g.home.abbr, 'w-7 h-7')}
                  <div class="min-w-0">
                    <div class="font-extrabold text-sm text-white truncate">${esc(g.home.name)}</div>
                    <div class="text-[11px] text-slate-400">${esc(g.home.abbr)}${g.home.record ? ` (${esc(g.home.record)})` : ''}</div>
                  </div>
                </div>
                <span class="font-display text-2xl font-black text-white num-tab">${isPre ? '' : g.home.score}</span>
              </div>
              <div class="pt-3 border-t border-white/[0.07] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div class="bg-[#0B1220] rounded-lg p-2.5 border border-white/[0.06] space-y-1">
                  <div class="text-[10px] font-black uppercase text-slate-400">${esc(g.away.abbr)} Leaders</div>
                  ${renderLeaders(g.away.leaders)}
                </div>
                <div class="bg-[#0B1220] rounded-lg p-2.5 border border-white/[0.06] space-y-1">
                  <div class="text-[10px] font-black uppercase text-slate-400">${esc(g.home.abbr)} Leaders</div>
                  ${renderLeaders(g.home.leaders)}
                </div>
              </div>
            </div>
            <div class="px-4 py-2 bg-[#0B1220] border-t border-white/[0.07] flex items-center justify-between text-[11px]">
              <button data-jump-team="${esc(g.away.abbr)}" class="inline-flex items-center gap-1 font-bold text-[#60A5FA] hover:text-white transition"><span>${esc(g.away.abbr)} Props</span>${icon('arrowRight', 'w-3 h-3')}</button>
              <button data-jump-team="${esc(g.home.abbr)}" class="inline-flex items-center gap-1 font-bold text-[#60A5FA] hover:text-white transition"><span>${esc(g.home.abbr)} Props</span>${icon('arrowRight', 'w-3 h-3')}</button>
            </div>
          </div>
        `;
      }).join('');
    }
  }

  const injContainer = document.getElementById('injuryListContainer');
  if (injContainer) {
    const q = state.injurySearch.trim().toLowerCase();
    const filter = state.injuryFilter;
    let list = Array.isArray(state.injuries) ? state.injuries : [];
    if (q) {
      list = list.filter((i) =>
        i.name.toLowerCase().includes(q) ||
        i.team.toLowerCase().includes(q) ||
        i.teamName.toLowerCase().includes(q) ||
        i.detail.toLowerCase().includes(q)
      );
    }
    if (filter === 'OUT') list = list.filter((i) => getInjuryShortTag(i.status) === 'OUT');
    else if (filter === 'DTD') {
      list = list.filter((i) => {
        const t = getInjuryShortTag(i.status);
        return t === 'DTD' || t === 'Q' || t === 'DOUBT';
      });
    }

    if (list.length === 0) {
      injContainer.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">No matching injury entries found.</div>`;
    } else {
      injContainer.innerHTML = list.slice(0, 60).map((inj) => `
        <div class="px-4 py-2.5 flex items-start justify-between gap-3 hover:bg-[#18243A]/60 transition">
          <div class="flex items-start gap-2.5 min-w-0">
            ${inj.teamLogo ? renderTeamLogoHtml(inj.teamLogo, inj.team, 'w-5 h-5 mt-0.5') : ''}
            <div class="min-w-0">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-xs font-extrabold text-white">${esc(inj.name)}</span>
                <span class="text-[10px] font-bold text-slate-400">${esc(inj.team)}${inj.pos ? ` • ${esc(inj.pos)}` : ''}</span>
              </div>
              ${inj.detail ? `<p class="text-[11px] text-slate-400 mt-0.5 leading-snug">${esc(inj.detail)}</p>` : ''}
            </div>
          </div>
          <span class="shrink-0">${renderDarkInjuryPill({ status: inj.status, detail: inj.detail })}</span>
        </div>
      `).join('');
    }
  }
}

export function renderSlip(state, { flashMetrics = false } = {}) {
  const count = state.slip.length;
  document.getElementById('slipCountBadge').textContent = count;
  const oldMobileBadge = document.getElementById('mobileSlipBadge');
  if (oldMobileBadge) oldMobileBadge.textContent = count;
  const bottomBadge = document.getElementById('mobileBottomSlipBadge');
  if (bottomBadge) {
    bottomBadge.textContent = count;
    bottomBadge.classList.toggle('hidden', count === 0);
  }
  document.getElementById('savedSlipsCount').textContent = state.savedSlips.length;

  document.querySelectorAll('.slip-tab-btn').forEach((btn) => {
    const active = btn.dataset.slipTab === state.slipTab;
    btn.className = active
      ? 'slip-tab-btn py-1.5 rounded-lg bg-[#18243A] text-white transition'
      : 'slip-tab-btn py-1.5 rounded-lg text-slate-400 hover:text-white transition';
  });
  document.getElementById('slipActiveView').classList.toggle('hidden', state.slipTab !== 'active');
  document.getElementById('slipSavedView').classList.toggle('hidden', state.slipTab !== 'saved');

  const savedView = document.getElementById('slipSavedView');
  if (savedView) {
    if (state.savedSlips.length === 0) {
      savedView.innerHTML = `<div class="py-8 text-center text-xs text-slate-400">No saved tickets yet. Click <strong class="text-white">Save Ticket</strong> on an active slip to track it here.</div>`;
    } else {
      savedView.innerHTML = state.savedSlips.map((s) => `
        <div class="p-3 rounded-xl border border-white/[0.08] bg-[#18243A] space-y-2 num-tab">
          <div class="flex items-start justify-between gap-2">
            <div>
              <div class="text-xs font-extrabold text-white">${esc(s.title)}</div>
              <div class="text-[10px] text-slate-400">${esc(s.savedAt)} • ${s.legs.length} Legs • ${esc(s.combinedOdds)}</div>
            </div>
            <button data-delete-saved="${esc(s.id)}" aria-label="Delete saved ticket" class="text-slate-400 hover:text-rose-400 p-1 transition">${icon('x', 'w-3.5 h-3.5')}</button>
          </div>
          <div class="space-y-1">
            ${s.legs.map((l) => `<div class="text-[11px] text-slate-300 truncate">• <strong class="text-white">${esc(l.type === 'prop' ? l.playerName : l.matchup)}:</strong> ${esc(l.label)}</div>`).join('')}
          </div>
          <div class="flex items-center justify-between pt-1.5 border-t border-white/[0.08]">
            <span class="inline-flex items-center gap-1 text-[10px] font-bold text-[#2DC47D]">${formatPhp(s.stake, 0)}${icon('arrowRight', 'w-2.5 h-2.5')}${formatPhp(s.estPayout)}</span>
            <button data-load-saved="${esc(s.id)}" class="text-[10px] font-bold text-[#60A5FA] hover:text-white transition">Load Slip</button>
          </div>
        </div>
      `).join('');
    }
  }

  const metrics = calculateParlayMetrics(state.slip, state.stake);
  const emptyEl = document.getElementById('slipEmptyState');
  const footerEl = document.getElementById('slipFooter');
  const listEl = document.getElementById('slipLegsList');
  const alertsEl = document.getElementById('slipAlertsBox');

  const floatBar = document.getElementById('mobileFloatingSlipBar');
  const syncFloatBar = (cnt, oddsStr, payoutStr) => {
    if (!floatBar) return;
    const fc = document.getElementById('mobileFloatCount');
    const fo = document.getElementById('mobileFloatOdds');
    const fp = document.getElementById('mobileFloatPayout');
    if (fc) fc.textContent = cnt;
    if (fo) fo.textContent = oddsStr;
    if (fp) fp.textContent = payoutStr;
    const show = cnt > 0 && !state.mobileSlipOpen;
    floatBar.classList.toggle('hidden', !show);
    floatBar.classList.toggle('flex', show);
  };

  if (count === 0) {
    emptyEl.classList.remove('hidden');
    footerEl.classList.add('hidden');
    alertsEl.classList.add('hidden');
    listEl.innerHTML = '';
    document.getElementById('slipCombinedOdds').textContent = '—';
    document.getElementById('slipHitProb').textContent = '—';
    const evReset = document.getElementById('slipEvBadge');
    evReset.textContent = '—';
    evReset.className = 'font-display text-lg font-black text-slate-400 leading-tight mt-0.5';
    syncFloatBar(0, '—', '₱0.00');
    return;
  }

  emptyEl.classList.add('hidden');
  footerEl.classList.remove('hidden');
  syncFloatBar(count, metrics.combinedAmericanFormatted, formatPhp(metrics.estPayout));

  document.getElementById('slipCombinedOdds').textContent = metrics.combinedAmericanFormatted;
  document.getElementById('slipHitProb').textContent = `${metrics.modelHitProb}%`;
  const evEl = document.getElementById('slipEvBadge');
  evEl.textContent = `${metrics.parlayEv > 0 ? '+' : ''}${metrics.parlayEv.toFixed(1)}%`;
  evEl.className = `font-display text-lg font-black leading-tight mt-0.5 ${metrics.parlayEv > 0 ? 'text-[#2DC47D]' : metrics.parlayEv >= -5 ? 'text-slate-200' : 'text-[#F43F5E]'}`;

  if (flashMetrics) {
    document.querySelectorAll('#slipMetricsStrip > div').forEach((box) => {
      box.classList.remove('bp-flash-odds');
      void box.offsetWidth;
      box.classList.add('bp-flash-odds');
    });
  }

  document.getElementById('slipPayoutValue').textContent = formatPhp(metrics.estPayout);
  document.getElementById('slipProfitValue').textContent = formatPhp(metrics.estProfit);
  const riskEl = document.getElementById('slipRiskLabel');
  riskEl.textContent = metrics.riskGrade;
  riskEl.className = `font-bold ${metrics.riskGrade === 'High Floor' ? 'text-[#2DC47D]' : metrics.riskGrade === 'Balanced' ? 'text-[#60A5FA]' : 'text-[#F5B731]'}`;

  const warnings = computeSlipWarnings(state.slip, state.players);
  if (warnings.length > 0) {
    alertsEl.classList.remove('hidden');
    alertsEl.innerHTML = warnings.map((w) => {
      const cls = w.level === 'danger'
        ? 'bg-rose-500/15 border-rose-500/35 text-rose-200'
        : w.level === 'warn'
          ? 'bg-amber-500/15 border-amber-500/35 text-amber-200'
          : 'bg-blue-500/15 border-blue-500/35 text-blue-200';
      return `<div class="px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold leading-snug ${cls}">${esc(w.text)}</div>`;
    }).join('');
  } else {
    alertsEl.classList.add('hidden');
  }

  listEl.innerHTML = state.slip.map((leg) => {
    const isProp = leg.type === 'prop';
    const meta = isProp ? MARKETS[leg.market] : null;
    const canWater = isProp && meta && (leg.side === 'under' ? leg.line < meta.max : leg.line > meta.min);

    return `
      <div class="p-2.5 rounded-xl border border-white/[0.08] bg-[#18243A] space-y-1.5 num-tab">
        <div class="flex items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-xs font-extrabold text-white truncate">${esc(isProp ? leg.playerName : leg.matchup)}</span>
              ${isProp ? `<span class="text-[10px] font-bold text-slate-400">${esc(leg.team)}</span>` : `<span class="text-[9px] font-black px-1 py-0.2 rounded bg-blue-500/20 text-[#60A5FA]">GAME</span>`}
              ${isProp && leg.injuryStatus ? renderDarkInjuryPill({ status: leg.injuryStatus }) : ''}
            </div>
            <div class="text-xs font-black text-[#2DC47D] mt-0.5">
              ${esc(leg.label)} <span class="text-slate-300 font-bold">(${esc(formatAmericanOdds(leg.odds))})</span>
            </div>
          </div>
          <button data-remove-leg="${esc(leg.id)}" aria-label="Remove leg" class="text-slate-400 hover:text-rose-400 p-1 shrink-0 transition">${icon('x', 'w-3.5 h-3.5')}</button>
        </div>
        <div class="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.06]">
          <div class="flex items-center gap-1.5 text-[10px] font-bold text-slate-400">
            ${isProp ? `${renderStarsHtml(leg.stars)} <span>${leg.coverProb}%</span>` : `<span>Est ${leg.coverProb}%</span>`}
          </div>
          ${canWater ? `<button data-water-leg="${esc(leg.id)}" class="px-2 py-0.5 rounded bg-[#0D1626] border border-white/15 hover:border-[#2DC47D] text-[10px] font-bold text-slate-200 transition">Safer (${leg.side === 'under' ? '+' : '-'}${meta.waterStep})</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

export function renderMobileSlipVisibility(state) {
  const panel = document.getElementById('parlaySlipPanel');
  const floatBar = document.getElementById('mobileFloatingSlipBar');
  if (!panel) return;
  if (state.mobileSlipOpen) {
    panel.className = 'fixed inset-0 z-40 overflow-y-auto bg-[#060D1A] p-3 bp-sheet-in lg:p-0 lg:static lg:z-auto lg:block lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[84px] space-y-4';
    document.body.style.overflow = 'hidden';
    if (floatBar) {
      floatBar.classList.add('hidden');
      floatBar.classList.remove('flex');
    }
  } else {
    panel.className = 'hidden lg:block lg:col-span-4 xl:col-span-3 lg:sticky lg:top-[84px] space-y-4';
    document.body.style.overflow = '';
    if (floatBar && state.slip.length > 0) {
      floatBar.classList.remove('hidden');
      floatBar.classList.add('flex');
    }
  }
}
