import {
  STORAGE_KEY,
  SAVED_SLIPS_KEY,
  DEFAULT_STAKE,
  MARKETS,
  getStatValue,
  evaluateProp,
  findGameForTeam
} from './config.js';
import { fetchNbaData, fetchPlayerGamelog } from './api.js';
import {
  buildPropLeg,
  buildGameLeg,
  refreshLegLiveMetrics,
  calculateParlayMetrics,
  buildAutoParlay,
  waterDownLeg,
  formatSlipText
} from './parlay.js';
import {
  showToast,
  renderHeaderAndNav,
  buildBannerMessages,
  renderTopBanner,
  renderTrendingNow,
  renderScoreStrip,
  renderPicksForYou,
  renderToolsCarousel,
  populateSelectors,
  renderCheatSheet,
  renderOdds,
  renderWizard,
  renderAnalyzer,
  renderMatchups,
  renderSlip,
  renderMobileSlipVisibility
} from './ui.js';

const state = {
  players: [],
  games: [],
  injuries: [],
  season: '',
  isLiveApi: false,
  syncLabel: 'Connecting...',
  dates: null,
  activeDate: '',
  dateSlot: 'today',
  autoSyncEnabled: true,
  autoSyncSecondsLeft: 60,

  activeTab: 'picks',
  picksMarketFilter: 'ALL',
  picksLimit: 8,
  bannerIndex: 0,
  toolCarouselIndex: 0,

  market: 'pts',
  lineMode: 'consensus',
  altLine: 15,
  slateOnly: true,
  userToggledSlate: false,
  search: '',
  teamFilter: 'ALL',
  sideFilter: 'ALL',
  minStar: 1,
  sortBy: 'rating',

  wizardBoardMarket: 'ALL',
  matchupFilter: 'ALL',
  injurySearch: '',
  injuryFilter: 'ALL',

  analyzerPlayerId: '',
  analyzerMarket: 'pts',
  analyzerSide: 'over',
  analyzerLine: 24.5,
  analyzerLoading: false,

  slip: [],
  savedSlips: [],
  slipTab: 'active',
  stake: DEFAULT_STAKE,
  mobileSlipOpen: false
};

let autoTimer = null;
let bannerTimer = null;
let bannerPaused = false;

function loadPersisted() {
  try {
    const rawSlip = localStorage.getItem(STORAGE_KEY);
    if (rawSlip) {
      const parsed = JSON.parse(rawSlip);
      if (Array.isArray(parsed)) state.slip = parsed;
    }
  } catch {
    // ignore
  }
  try {
    const rawSaved = localStorage.getItem(SAVED_SLIPS_KEY);
    if (rawSaved) {
      const parsed = JSON.parse(rawSaved);
      if (Array.isArray(parsed)) state.savedSlips = parsed;
    }
  } catch {
    // ignore
  }
}

function saveSlip() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state.slip));
  } catch {
    // ignore
  }
}

function saveHistory() {
  try {
    localStorage.setItem(SAVED_SLIPS_KEY, JSON.stringify(state.savedSlips.slice(0, 20)));
  } catch {
    // ignore
  }
}

function triggerPop(el) {
  if (!el) return;
  el.classList.remove('bp-pop');
  void el.offsetWidth;
  el.classList.add('bp-pop');
}

function renderActiveView() {
  if (state.activeTab === 'picks') renderPicksForYou(state);
  else if (state.activeTab === 'cheatsheet') renderCheatSheet(state);
  else if (state.activeTab === 'odds') renderOdds(state);
  else if (state.activeTab === 'wizard') renderWizard(state);
  else if (state.activeTab === 'analyzer') renderAnalyzer(state);
  else if (state.activeTab === 'matchups') renderMatchups(state);
}

function renderAll() {
  renderHeaderAndNav(state);
  renderTopBanner(state);
  renderTrendingNow(state);
  renderScoreStrip(state);
  populateSelectors(state);
  renderActiveView();
  renderSlip(state);
  renderToolsCarousel(state);
  renderMobileSlipVisibility(state);
}

function ensureAnalyzerPlayerDefaults() {
  if (!state.players.length) return;
  let player = state.players.find((p) => p.id === state.analyzerPlayerId);
  if (!player) {
    const activeTeams = new Set(state.games.flatMap((g) => [g.away.abbr, g.home.abbr]));
    player = state.players.find((p) => activeTeams.has(p.team) && p.injury?.status !== 'Out') || state.players[0];
    state.analyzerPlayerId = player.id;
  }
  const avg = getStatValue(player, state.analyzerMarket);
  state.analyzerLine = Math.max(0.5, Math.floor(avg) + 0.5);
}

async function openPlayerAnalyzer(playerId, marketOverride = null) {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;

  state.analyzerPlayerId = player.id;
  if (marketOverride && MARKETS[marketOverride]) {
    state.analyzerMarket = marketOverride;
  }
  state.analyzerSide = 'over';
  const avg = getStatValue(player, state.analyzerMarket);
  state.analyzerLine = Math.max(0.5, Math.floor(avg) + 0.5);
  state.activeTab = 'analyzer';

  renderHeaderAndNav(state);
  renderAnalyzer(state);

  if (player.espnId && (!Array.isArray(player.recentGames) || player.recentGames.length < 10)) {
    state.analyzerLoading = true;
    renderAnalyzer(state);
    try {
      const logs = await fetchPlayerGamelog(player.espnId);
      if (logs.length > 0) player.recentGames = logs;
    } catch {
      // silent
    } finally {
      state.analyzerLoading = false;
      renderAnalyzer(state);
      if (state.activeTab === 'cheatsheet') renderCheatSheet(state);
    }
  }
}

async function syncLive(silent = false, targetDate = '') {
  const icon = document.getElementById('syncSpinnerIcon');
  if (icon) icon.classList.add('animate-spin');

  try {
    const dateParam = targetDate || (state.dates && state.dates[state.dateSlot]) || '';
    const data = await fetchNbaData(dateParam);

    if (Array.isArray(data.players) && data.players.length > 0) {
      const existingLogs = new Map();
      for (const p of state.players) {
        if (p.espnId && Array.isArray(p.recentGames) && p.recentGames.length > 10) {
          existingLogs.set(p.espnId, p.recentGames);
        }
      }
      state.players = data.players.map((p) => {
        const cached = p.espnId ? existingLogs.get(p.espnId) : null;
        if (cached && (!p.recentGames || cached.length >= p.recentGames.length)) {
          return { ...p, recentGames: cached };
        }
        return p;
      });
    }

    if (Array.isArray(data.games)) state.games = data.games;
    if (Array.isArray(data.injuries)) state.injuries = data.injuries;
    if (data.dates) state.dates = data.dates;
    if (data.activeDate) state.activeDate = data.activeDate;
    if (data.season) state.season = data.season;
    state.isLiveApi = Boolean(data.isLiveApi);

    if (!state.userToggledSlate) {
      const activeTeams = new Set(state.games.flatMap((g) => [g.away.abbr, g.home.abbr]));
      const slateCount = state.players.filter((p) => activeTeams.has(p.team)).length;
      state.slateOnly = slateCount >= 6;
    }

    state.slip = state.slip.map((l) => refreshLegLiveMetrics(l, state.players, state.games));
    saveSlip();
    ensureAnalyzerPlayerDefaults();

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    state.syncLabel = `${data.source || 'Live ESPN'} • ${timeStr}`;
    renderAll();

    if (!silent) {
      showToast(`Synced ${state.games.length} live games, ${state.players.length} players & ${state.injuries.length} injuries.`);
    }
  } catch {
    state.syncLabel = 'Offline Snapshot';
    renderHeaderAndNav(state);
    if (!silent) showToast('Could not reach live ESPN feed right now.', 'error');
  } finally {
    if (icon) icon.classList.remove('animate-spin');
  }
}

function startTimers() {
  if (autoTimer) clearInterval(autoTimer);
  autoTimer = setInterval(() => {
    if (!state.autoSyncEnabled) return;
    state.autoSyncSecondsLeft -= 1;
    if (state.autoSyncSecondsLeft <= 0) {
      state.autoSyncSecondsLeft = 60;
      syncLive(true);
    }
    renderHeaderAndNav(state);
  }, 1000);

  if (bannerTimer) clearInterval(bannerTimer);
  bannerTimer = setInterval(() => {
    if (bannerPaused) return;
    state.bannerIndex += 1;
    renderTopBanner(state);
  }, 6000);
}

function togglePropLeg(playerId, market, side, line, isAlt, sourceEl = null) {
  const player = state.players.find((p) => p.id === playerId);
  if (!player) return;

  const legId = `prop_${player.id}_${market}_${side}_${line}`;
  const idx = state.slip.findIndex((l) => l.id === legId);

  if (idx >= 0) {
    state.slip.splice(idx, 1);
    showToast(`Removed ${player.name} ${MARKETS[market].label}`, 'info');
  } else {
    const game = findGameForTeam(state.games, player.team);
    const ev = evaluateProp(player, market, line, side, game, { isAlt });
    state.slip.push(buildPropLeg(player, ev));
    state.slipTab = 'active';
    showToast(`Added ${player.name} ${side === 'under' ? 'Under' : 'Over'} ${line} ${MARKETS[market].label}`);
  }

  saveSlip();
  renderSlip(state, { flashMetrics: true });
  renderActiveView();
  if (sourceEl) triggerPop(sourceEl);
}

function toggleGameLeg(gameId, betType, side, sourceEl = null) {
  const game = state.games.find((g) => String(g.id) === String(gameId));
  if (!game) return;
  const legId = `game_${game.id}_${betType}_${side}`;
  const idx = state.slip.findIndex((l) => l.id === legId);

  if (idx >= 0) {
    state.slip.splice(idx, 1);
    showToast(`Removed ${game.shortName} ${betType}`, 'info');
  } else {
    const leg = buildGameLeg(game, betType, side);
    state.slip.push(leg);
    state.slipTab = 'active';
    showToast(`Added ${leg.label} (${game.shortName}) to slip`);
  }

  saveSlip();
  renderSlip(state, { flashMetrics: true });
  renderActiveView();
  if (sourceEl) triggerPop(sourceEl);
}

function handleAutoBuild(options) {
  const legs = buildAutoParlay(state.players, state.games, options);
  if (legs.length === 0) {
    showToast('Could not find enough eligible legs — try switching off Today\'s Slate.', 'info');
    return;
  }
  state.slip = legs;
  state.slipTab = 'active';
  saveSlip();
  renderSlip(state, { flashMetrics: true });
  renderActiveView();
  showToast(`Built ${legs.length}-leg independent parlay in My Parlay Slip!`);
}

function copyTicket() {
  if (state.slip.length === 0) return;
  const metrics = calculateParlayMetrics(state.slip, state.stake);
  const text = formatSlipText(state.slip, metrics, state.stake, state.syncLabel);

  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text)
      .then(() => showToast('Parlay ticket copied to clipboard!'))
      .catch(() => fallbackCopy(text));
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('Parlay ticket copied to clipboard!');
  } catch {
    showToast('Copy failed — please select manually.', 'error');
  }
  ta.remove();
}

function switchTab(tabName) {
  state.activeTab = tabName;
  renderHeaderAndNav(state);
  renderActiveView();
  if (tabName === 'analyzer') {
    const p = state.players.find((x) => x.id === state.analyzerPlayerId);
    if (p?.espnId && (!p.recentGames || p.recentGames.length < 10)) {
      openPlayerAnalyzer(p.id, state.analyzerMarket);
    }
  }
}

function bindEvents() {
  document.addEventListener('click', (e) => {
    const navBtn = e.target.closest('[data-tab]');
    if (navBtn) {
      switchTab(navBtn.dataset.tab);
      return;
    }

    const jumpTabBtn = e.target.closest('[data-jump-tab]');
    if (jumpTabBtn) {
      switchTab(jumpTabBtn.dataset.jumpTab);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    const tickerBtn = e.target.closest('[data-ticker-game]');
    if (tickerBtn) {
      const teams = tickerBtn.dataset.tickerGame.split(',');
      state.activeTab = 'cheatsheet';
      state.slateOnly = false;
      state.userToggledSlate = true;
      state.teamFilter = teams.includes(state.teamFilter) ? 'ALL' : teams[0];
      renderHeaderAndNav(state);
      populateSelectors(state);
      renderCheatSheet(state);
      showToast(state.teamFilter === 'ALL' ? 'Showing all teams' : `Filtered Cheat Sheet to ${state.teamFilter}`, 'info');
      return;
    }

    const mktBtn = e.target.closest('[data-market]');
    if (mktBtn) {
      const m = mktBtn.dataset.market;
      state.market = m;
      state.altLine = MARKETS[m].defaultLine;
      renderCheatSheet(state);
      return;
    }

    const modeBtn = e.target.closest('[data-line-mode]');
    if (modeBtn) {
      state.lineMode = modeBtn.dataset.lineMode;
      renderCheatSheet(state);
      return;
    }

    const altPresetBtn = e.target.closest('[data-alt-preset]');
    if (altPresetBtn) {
      const [m, ln] = altPresetBtn.dataset.altPreset.split(':');
      state.lineMode = 'alt';
      state.market = m;
      state.altLine = Number(ln);
      renderCheatSheet(state);
      return;
    }

    const inspectBtn = e.target.closest('[data-inspect-player]');
    if (inspectBtn) {
      openPlayerAnalyzer(inspectBtn.dataset.inspectPlayer, state.activeTab === 'cheatsheet' ? state.market : null);
      return;
    }

    const jumpBtn = e.target.closest('[data-jump-team]');
    if (jumpBtn) {
      state.teamFilter = jumpBtn.dataset.jumpTeam;
      state.slateOnly = false;
      state.userToggledSlate = true;
      switchTab('cheatsheet');
      populateSelectors(state);
      return;
    }

    const propBtn = e.target.closest('[data-toggle-prop]');
    if (propBtn) {
      const [pid, mkt, side, ln, altFlag] = propBtn.dataset.toggleProp.split('|');
      togglePropLeg(pid, mkt, side, Number(ln), altFlag === '1', propBtn);
      return;
    }

    const gameBtn = e.target.closest('[data-toggle-game]');
    if (gameBtn) {
      const [gid, betType, side] = gameBtn.dataset.toggleGame.split('|');
      toggleGameLeg(gid, betType, side, gameBtn);
      return;
    }

    const rmBtn = e.target.closest('[data-remove-leg]');
    if (rmBtn) {
      state.slip = state.slip.filter((l) => l.id !== rmBtn.dataset.removeLeg);
      saveSlip();
      renderSlip(state, { flashMetrics: true });
      renderActiveView();
      return;
    }

    const waterBtn = e.target.closest('[data-water-leg]');
    if (waterBtn) {
      const idx = state.slip.findIndex((l) => l.id === waterBtn.dataset.waterLeg);
      if (idx >= 0) {
        const next = waterDownLeg(state.slip[idx], state.players, state.games);
        if (next) {
          state.slip[idx] = next;
          saveSlip();
          renderSlip(state, { flashMetrics: true });
          renderActiveView();
          showToast(`Adjusted ${next.playerName} to safer line: ${next.label}`);
        }
      }
      return;
    }

    const wizPreset = e.target.closest('[data-wiz-preset]');
    if (wizPreset) {
      handleAutoBuild({ mode: wizPreset.dataset.wizPreset, slateOnly: document.getElementById('wizSlateOnly')?.checked ?? true });
      return;
    }

    const mfBtn = e.target.closest('[data-mfilter]');
    if (mfBtn) {
      state.matchupFilter = mfBtn.dataset.mfilter;
      renderMatchups(state);
      return;
    }

    const anaSideBtn = e.target.closest('[data-ana-side]');
    if (anaSideBtn) {
      state.analyzerSide = anaSideBtn.dataset.anaSide;
      renderAnalyzer(state);
      return;
    }

    const slipTabBtn = e.target.closest('[data-slip-tab]');
    if (slipTabBtn) {
      state.slipTab = slipTabBtn.dataset.slipTab;
      renderSlip(state);
      return;
    }

    const stakeChip = e.target.closest('[data-stake]');
    if (stakeChip) {
      state.stake = Number(stakeChip.dataset.stake) || DEFAULT_STAKE;
      const inp = document.getElementById('stakeInput');
      if (inp) inp.value = state.stake;
      renderSlip(state);
      return;
    }

    const loadSavedBtn = e.target.closest('[data-load-saved]');
    if (loadSavedBtn) {
      const found = state.savedSlips.find((s) => s.id === loadSavedBtn.dataset.loadSaved);
      if (found) {
        state.slip = found.legs.map((l) => refreshLegLiveMetrics({ ...l }, state.players, state.games));
        state.stake = Number(found.stake) || DEFAULT_STAKE;
        const inp = document.getElementById('stakeInput');
        if (inp) inp.value = state.stake;
        state.slipTab = 'active';
        saveSlip();
        renderSlip(state, { flashMetrics: true });
        renderActiveView();
        showToast(`Loaded "${found.title}"`);
      }
      return;
    }

    const delSavedBtn = e.target.closest('[data-delete-saved]');
    if (delSavedBtn) {
      state.savedSlips = state.savedSlips.filter((s) => s.id !== delSavedBtn.dataset.deleteSaved);
      saveHistory();
      renderSlip(state);
      showToast('Deleted saved ticket', 'info');
    }
  });

  // Top emerald announcement bar hover pause + click action
  const topBannerBtn = document.getElementById('topBannerBtn');
  if (topBannerBtn) {
    topBannerBtn.addEventListener('mouseenter', () => { bannerPaused = true; });
    topBannerBtn.addEventListener('mouseleave', () => { bannerPaused = false; });
    topBannerBtn.addEventListener('click', () => {
      const msgs = buildBannerMessages(state);
      const cur = msgs[state.bannerIndex % msgs.length];
      if (cur?.action === 'inspect' && cur.playerId) {
        openPlayerAnalyzer(cur.playerId, cur.market || 'pts');
      } else if (cur?.tab) {
        switchTab(cur.tab);
      }
    });
  }

  // Search sync
  const handleSearch = (val) => {
    state.search = val;
    const g = document.getElementById('globalSearchInput');
    const m = document.getElementById('mobileSearchInput');
    const c = document.getElementById('clearSearchBtn');
    if (g && g.value !== val) g.value = val;
    if (m && m.value !== val) m.value = val;
    if (c) c.classList.toggle('hidden', !val);
    if (val.trim().length >= 2 && state.activeTab !== 'cheatsheet') {
      switchTab('cheatsheet');
    } else if (state.activeTab === 'cheatsheet') {
      renderCheatSheet(state);
    }
  };
  document.getElementById('globalSearchInput')?.addEventListener('input', (e) => handleSearch(e.target.value));
  document.getElementById('mobileSearchInput')?.addEventListener('input', (e) => handleSearch(e.target.value));
  document.getElementById('clearSearchBtn')?.addEventListener('click', () => handleSearch(''));

  document.getElementById('brandHomeBtn')?.addEventListener('click', () => switchTab('picks'));
  document.getElementById('headerWizardOrb')?.addEventListener('click', () => switchTab('wizard'));
  document.getElementById('heroQuickParlayBtn')?.addEventListener('click', () => handleAutoBuild({ mode: 'safe3', slateOnly: true }));

  // Date selectors
  const handleDateChange = (slot) => {
    state.dateSlot = slot;
    state.userToggledSlate = false;
    state.autoSyncSecondsLeft = 60;
    state.picksLimit = 8;
    renderHeaderAndNav(state);
    syncLive(false, state.dates?.[slot] || '');
  };
  document.getElementById('headerDateSelect')?.addEventListener('change', (e) => handleDateChange(e.target.value));
  document.getElementById('mobileDateSelect')?.addEventListener('change', (e) => handleDateChange(e.target.value));

  // Picks For You controls
  document.getElementById('picksMarketFilter')?.addEventListener('change', (e) => {
    state.picksMarketFilter = e.target.value;
    state.picksLimit = 8;
    renderPicksForYou(state);
  });
  document.getElementById('picksLoadMoreBtn')?.addEventListener('click', () => {
    state.picksLimit += 8;
    renderPicksForYou(state);
  });

  // Tools carousel
  document.getElementById('toolPrevBtn')?.addEventListener('click', () => {
    state.toolCarouselIndex -= 1;
    renderToolsCarousel(state);
  });
  document.getElementById('toolNextBtn')?.addEventListener('click', () => {
    state.toolCarouselIndex += 1;
    renderToolsCarousel(state);
  });

  // Cheat Sheet filters
  document.getElementById('slateOnlyToggle')?.addEventListener('click', () => {
    state.slateOnly = !state.slateOnly;
    state.userToggledSlate = true;
    renderCheatSheet(state);
  });
  document.getElementById('teamFilterSelect')?.addEventListener('change', (e) => {
    state.teamFilter = e.target.value;
    renderCheatSheet(state);
  });
  document.getElementById('sideFilterSelect')?.addEventListener('change', (e) => {
    state.sideFilter = e.target.value;
    renderCheatSheet(state);
  });
  document.getElementById('minStarSelect')?.addEventListener('change', (e) => {
    state.minStar = Number(e.target.value) || 1;
    renderCheatSheet(state);
  });
  document.getElementById('sortBySelect')?.addEventListener('change', (e) => {
    state.sortBy = e.target.value;
    renderCheatSheet(state);
  });
  document.getElementById('altLineSlider')?.addEventListener('input', (e) => {
    state.altLine = Number(e.target.value);
    renderCheatSheet(state);
  });

  // Wizard controls
  document.getElementById('wizGenerateBtn')?.addEventListener('click', () => {
    handleAutoBuild({
      mode: 'custom',
      legCount: Number(document.getElementById('wizLegCount')?.value) || 3,
      risk: document.getElementById('wizRiskStyle')?.value || 'safe',
      market: document.getElementById('wizCustomMarket')?.value || 'ALL',
      slateOnly: document.getElementById('wizSlateOnly')?.checked ?? true
    });
  });
  document.getElementById('wizardBoardMarket')?.addEventListener('change', (e) => {
    state.wizardBoardMarket = e.target.value;
    renderWizard(state);
  });

  // Analyzer controls
  document.getElementById('analyzerPlayerSelect')?.addEventListener('change', (e) => {
    openPlayerAnalyzer(e.target.value, state.analyzerMarket);
  });
  document.getElementById('analyzerMarketSelect')?.addEventListener('change', (e) => {
    state.analyzerMarket = e.target.value;
    const p = state.players.find((x) => x.id === state.analyzerPlayerId);
    if (p) state.analyzerLine = Math.max(0.5, Math.floor(getStatValue(p, state.analyzerMarket)) + 0.5);
    renderAnalyzer(state);
  });
  document.getElementById('anaLineMinus')?.addEventListener('click', () => {
    const meta = MARKETS[state.analyzerMarket] || MARKETS.pts;
    state.analyzerLine = Math.max(meta.min, Number((state.analyzerLine - 0.5).toFixed(1)));
    renderAnalyzer(state);
  });
  document.getElementById('anaLinePlus')?.addEventListener('click', () => {
    const meta = MARKETS[state.analyzerMarket] || MARKETS.pts;
    state.analyzerLine = Math.min(meta.max, Number((state.analyzerLine + 0.5).toFixed(1)));
    renderAnalyzer(state);
  });
  document.getElementById('anaAddCurrentBtn')?.addEventListener('click', (e) => {
    const p = state.players.find((x) => x.id === state.analyzerPlayerId);
    if (!p) return;
    const consensusLine = Math.max(0.5, Math.floor(getStatValue(p, state.analyzerMarket)) + 0.5);
    const isAlt = Math.abs(state.analyzerLine - consensusLine) >= 1;
    togglePropLeg(p.id, state.analyzerMarket, state.analyzerSide, state.analyzerLine, isAlt, e.currentTarget);
  });

  // Injuries filters
  document.getElementById('injurySearchInput')?.addEventListener('input', (e) => {
    state.injurySearch = e.target.value;
    renderMatchups(state);
  });
  document.getElementById('injuryStatusFilter')?.addEventListener('change', (e) => {
    state.injuryFilter = e.target.value;
    renderMatchups(state);
  });

  // Sync controls
  document.getElementById('syncNowBtn')?.addEventListener('click', () => {
    state.autoSyncSecondsLeft = 60;
    syncLive(false);
  });
  document.getElementById('autoSyncToggleBtn')?.addEventListener('click', () => {
    state.autoSyncEnabled = !state.autoSyncEnabled;
    state.autoSyncSecondsLeft = 60;
    renderHeaderAndNav(state);
    showToast(state.autoSyncEnabled ? 'Auto-sync ON (every 60s)' : 'Auto-sync paused', 'info');
  });

  // Slip actions
  document.getElementById('clearSlipBtn')?.addEventListener('click', () => {
    if (state.slip.length === 0) return;
    state.slip = [];
    saveSlip();
    renderSlip(state);
    renderActiveView();
    showToast('Parlay slip cleared', 'info');
  });
  document.getElementById('slipQuickFillBtn')?.addEventListener('click', () => {
    handleAutoBuild({ mode: 'safe3', slateOnly: true });
  });
  document.getElementById('stakeInput')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    state.stake = Number.isFinite(val) && val > 0 ? val : DEFAULT_STAKE;
    renderSlip(state);
  });
  document.getElementById('saveSlipBtn')?.addEventListener('click', () => {
    if (state.slip.length === 0) return;
    const metrics = calculateParlayMetrics(state.slip, state.stake);
    const saved = {
      id: `saved_${Date.now()}`,
      title: `${state.slip.length}-Leg Parlay (${metrics.riskGrade})`,
      savedAt: new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
      legs: JSON.parse(JSON.stringify(state.slip)),
      stake: state.stake,
      combinedOdds: metrics.combinedAmericanFormatted,
      estPayout: metrics.estPayout
    };
    state.savedSlips.unshift(saved);
    saveHistory();
    renderSlip(state);
    showToast('Saved ticket to Saved Slips!');
  });
  document.getElementById('copySlipBtn')?.addEventListener('click', copyTicket);

  // Mobile slip drawer, floating bar & bottom nav tab
  document.getElementById('mobileSlipToggleBtn')?.addEventListener('click', () => {
    state.mobileSlipOpen = true;
    renderMobileSlipVisibility(state);
  });
  document.getElementById('mobileBottomSlipBtn')?.addEventListener('click', () => {
    state.mobileSlipOpen = !state.mobileSlipOpen;
    renderMobileSlipVisibility(state);
  });
  document.getElementById('mobileFloatingSlipBar')?.addEventListener('click', () => {
    state.mobileSlipOpen = true;
    renderMobileSlipVisibility(state);
  });
  document.getElementById('closeMobileSlipBtn')?.addEventListener('click', () => {
    state.mobileSlipOpen = false;
    renderMobileSlipVisibility(state);
  });
}

loadPersisted();
bindEvents();
renderHeaderAndNav(state);
renderSlip(state);
renderToolsCarousel(state);
syncLive(true);
startTimers();
