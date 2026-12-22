# parlayPALDO

A BettingPros-inspired live NBA picks, DraftKings odds tracker, prop bet cheat sheet, and parlay planner with Philippine Peso (`PHP / ₱`) payout calculation. All research tools are free and auto-update directly from ESPN's public NBA APIs with zero hardcoded player/game data and zero API keys required.

## Live Auto-Updating Data
- **Scores, Schedule & DraftKings Odds (`/api/nba-data`)**: Live scoreboard, tip-off status, Spread, Total (O/U), Moneyline, opening lines, team logos, and W–L records (`Yesterday / Today / Tomorrow` in US Eastern NBA time).
- **Season Leaders (`/api/nba-data`)**: Live PPG, RPG, APG, 3PM, STL, BLK, shooting splits, and player headshots deduplicated across the NBA.
- **Injury Report (`/api/nba-data`)**: Live `OUT` / `DTD` / `Q` tags attached to players and listed in the Matchups & Injuries view.
- **Game Logs (`/api/player-gamelog?espnId=...`)**: Real game-by-game box scores powering L5/L10/L15 hit rates and the Prop Analyzer chart.
- **Auto-Refresh & Edge Cache**: Vercel Edge caching (`s-maxage=60, stale-while-revalidate=180`), 60-second client polling, and daily cron refresh via `/api/cron-refresh`.

> Note: Free public APIs do not publish sportsbook *player-prop* lines. Player prop `.5` consensus lines, cover probabilities, EV, and 1–5 star ratings are dynamically calculated from each player's live season average, live last-5 form, and live DraftKings game total.

## Run Locally
```bash
node dev-server.js
```
Open `http://localhost:3000`.

## Deploy to Vercel
Push to GitHub and import into Vercel, or run:
```bash
vercel --prod
```
