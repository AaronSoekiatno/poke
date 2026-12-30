# Pokédex

Browse 1,025 Pokémon across nine generations, filter by type or region, and build six-member teams.

Use Node.js 22.13+ on the 22.x line or Node.js 24. Run `npm ci` to install dependencies, then `npm start` to serve the app at [localhost:3000](http://localhost:3000).

- `npm test` runs the Vitest suite once. Use `npm run test:watch` during development.
- `npm run build` type-checks the project and creates a Vite production build in `build/`.
- `npx playwright install chromium` installs the browser for `npm run test:browser`. The script runs a production build with local account and artwork fixtures.
- `npm run preview` serves the production build locally.

The catalog lives in `public/pokemon.json`. The picker uses local WebP thumbnail sheets generated from the [PokéAPI sprites repository](https://github.com/PokeAPI/sprites). Selected Pokémon still load full-resolution artwork from that repository.

The sheets ship with the app. To refresh the artwork, change the version directory in `scripts/thumbnails.mjs` and `src/services/thumbnail.ts`, run `npm run thumbnails` with network access, and commit the new sheets. Browsers cache versioned sheets for up to a year.

## Team ranking and Supabase

**Rank** uses live Supabase matchups and votes. Opening Rank starts an anonymous voting session if needed. Standalone builds without Supabase keep browser-only saves and unrestricted image sharing because accounts are unavailable.

To enable the live pool, follow these steps.

1. Apply any missing SQL files in `supabase/migrations` in filename order. After the initial ranking schema and functions, the starter migrations add 79 trainer teams and ratings. `20261221000500_daily_vote_count.sql` adds a private vote count for the current voter.
2. Enable anonymous sign-ins and the Email provider in Supabase Auth. Enable email confirmation and allow the development and production URLs as redirect destinations for confirmation links.
3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to the public key beginning with `sb_publishable_`. Never use a secret or service role key. Restart Vite. Set the same values before building for production. For a custom Supabase domain, also allow its origin in the Vercel connect-src directive.
4. Open **Rank** in a private browser session. Check that two trainer teams appear and **Skip** loads another pair. Return to **Customize** and check that local saves remain.

### Starter teams

Starter teams have a null `owner_id` and `snapshot.source` set to `starter`. They participate in voting and global rankings without appearing in personal profiles. Reapplying the roster file skips existing starter names, preserving their ratings and any withdrawals.

The 87 source rows cover nine generations. The import uses National Dex species for nicknames and alternate forms, picks the last listed evolution and keeps the first occurrence of each six-species set. Seven rows repeat an earlier lineup. Liko has five members and needs a sixth before inclusion. Tobias includes Mewtwo, marked unconfirmed in the source.

### Behavior and limits

The daily goal is 10 votes. **Your champion!** shows the portrait and name the voter chose on their tenth confirmed vote, regardless of the aggregate result. Guests and members can choose **Build my team** or **Keep voting**. Opening the builder preserves the current lineup. The bar counts saved votes since midnight in the browser's time zone and refreshes after a confirmed vote, at local midnight and when the tab becomes visible. Skips and duplicate submissions add nothing. Voting stays open after reaching the goal.

King of the Hill starts with a fresh pair. The next matchup appears automatically two seconds after selection, or as soon as the vote is confirmed and the next pair is ready if that takes longer. Each pick stays on its side for the next round. **Skip** replaces the challenger once a team has won. The server favors opponents that the voter hasn't recently skipped against this winner, then teams with fewer recorded votes. A new run starts on reload or when the winner is unavailable or has no other eligible challenger. Apply `20261230000100_king_of_the_hill.sql` before releasing the updated client. It keeps the existing `next_matchup` API and Elo calculation.

Rank requires at least two active teams outside the voter's account. Each pair accepts one vote per identity, independent of display order. Skipping leaves the pair eligible later. Underexposed teams receive extra chances to appear. Matchups expire after 15 minutes. Percentages use votes for that specific pair. Global ranks include all published teams, with equal ratings sharing a rank. Elo starts at 1,000 and uses K = 32 and a 400-point scale.

Each published snapshot stays fixed. Unpublishing retires its rating and removes it from matchmaking. Republishing starts a new record. Sharing exports only the portrait image. Existing team links still display a read-only snapshot after unpublishing.

Open **Profile** or **Publish team** to create an account or sign in with email and password. Confirm your email before signing in. Only registered accounts can publish. Guest voting and registered accounts have separate voting histories. Clearing browser storage can create a new guest identity. Before a wide launch, verify authentication rate limits, quotas, alerting and the moderation queue in staging. The migration tests use embedded PostgreSQL with stand-ins for Supabase roles and users.

## Hosting

Deploy the contents of `build/`, including the generated `_headers` file. If your host ignores that file, configure the listed response headers for all paths in the host's settings. The HTML fallback enforces resource restrictions and referrer privacy. Framing protection, MIME sniffing prevention, and browser permission restrictions require HTTP headers.

## Ranking safety and moderation

Apply migrations in filename order before releasing the client. Configure Supabase Auth IP rate limits and verify guest sign-in, registration, login and password recovery on your host.

The ranking migration limits each identity to 60 match requests and 40 votes per minute, 20 outstanding pairs, 12 active publications, 30 publications and 10 report requests per database day. The 10-vote daily goal is separate. Failed transactions roll back counters. Use gateway controls for rejected traffic. Guest deletion anonymizes historical votes but cannot reconstruct already lost votes. Schedule cleanup of expired unvoted pairs and inactive guest accounts according to your retention policy.

Use a privileged SQL console to review reports. The two flags withdraw the team and suspend future publishing respectively. Both false dismisses a report.

```sql
select t.id,t.name,count(*) as reports from ranking_private.reports r
join public.teams t on t.id=r.team where reviewed_at is null group by t.id;
-- After review, substitute the chosen team ID.
-- select ranking_private.review('team UUID', true, false);
```

## Accounts and saves

With Supabase configured, guests can build teams and recover a local draft. **Save team** and repeat shares take guests to **Profile** to sign in. Only **Publish team** opens the Create account dialog. After authentication, the original tab resumes the action with the current team. Saving creates a private cloud copy (up to 200 per account). Publishing creates a separate public snapshot.

Guests can copy a portrait or share it through the device once per browser profile. Opening the dialog, canceling a share, failing to copy or downloading a wallpaper does not use the allowance. The app records a successful share in browser storage. Clearing that storage resets the allowance.

If this browser has older local saves, **Import from this browser** opens one for saving to the account. Import leaves the original intact. Drafts and trainer presets are device-local and separated by account ID. Browser storage is accessible to other people using the same browser profile, so use separate browser profiles on shared devices.

Apply the accounts migration before enabling cloud saves. Enable confirmed email authentication and allowlist the app root as a Supabase redirect URL. Open PKCE recovery links in the requesting browser. Verify password recovery, cross-device saves and deletion using disposable staging accounts. Deletion requires a recent password sign-in. It removes private saves, retires public teams, anonymizes previous votes and clears that account's drafts and presets on the current browser. Copies shared by link, guest saves and browser data on other devices remain.

## Release checks and monitoring

GitHub Actions runs tests (including a fresh database migration install), TypeScript, a production build, Chromium flows and an npm audit on pushes, pull requests and Mondays. Dependabot checks npm packages and Actions weekly. Local browser tests intercept every request and need no hosted credentials. For a staging smoke test, verify account isolation in two browser profiles, guest login, recovery mail, publishing, report review and account deletion with test data.

After the error-count migration, production clients with a session can send one event per category per page. The client submits only a fixed category, never the error text, stack, page URL, credentials or team contents. In the SQL console, review daily counts with the following query.

```sql
select day,kind,events from ranking_private.error_counts order by day desc, events desc limit 28;
```

These are best-effort counts. They omit failures before the client starts or while disconnected and can be affected by repeat visits. Connect alerting to these counts through your hosting provider if needed.
