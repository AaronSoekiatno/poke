# Pokédex

Browse 1,025 Pokémon across nine generations, filter by type or region, and save six-member teams in your browser.

Use Node.js 22.13+ on the 22.x line or Node.js 24. Run `npm ci` to install dependencies, then `npm start` to serve the app at [localhost:3000](http://localhost:3000).

- `npm test` runs the Vitest suite once. Use `npm run test:watch` during development.
- `npm run build` type-checks the project and creates a Vite production build in `build/`.
- `npm run preview` serves the production build locally.

The catalog lives in `public/pokemon.json`. The picker uses local WebP thumbnail sheets generated from the [PokéAPI sprites repository](https://github.com/PokeAPI/sprites). Selected Pokémon still load full-resolution artwork from that repository.

The sheets ship with the app. To refresh the artwork, change the version directory in `scripts/thumbnails.mjs` and `src/services/thumbnail.ts`, run `npm run thumbnails` with network access, and commit the new sheets. Browsers cache versioned sheets for up to a year.

## Team ranking and Supabase

**Rank** only uses live Supabase matchups and votes. Without project settings, ranking, publishing and profiles are unavailable. The local team builder still works.

To enable the live pool, follow these steps.

1. Apply any missing SQL files in `supabase/migrations` in filename order. After the initial ranking schema and functions, the starter migrations add 79 trainer teams and ratings. `20261221000500_daily_vote_count.sql` adds a private vote count for the current voter.
2. Enable anonymous sign-ins and Google authentication. Register the Google provider callback URL shown by Supabase with the Google OAuth client. Keep the Google client secret in Supabase. Allow `http://localhost:3000/` and the production app URL as redirect destinations in Supabase.
3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to the public key beginning with `sb_publishable_`. Never use a secret or service role key. Restart Vite. Set the same values before building for production. For a custom Supabase domain, also allow its origin in the Vercel connect-src directive.
4. Open **Rank** in a private browser session. Check that two trainer teams appear and **Skip** loads another pair. To verify publishing, sign in with Google, publish a named team of six distinct Pokémon and confirm the snapshot in **Profile**. Unpublish it and check that local saves remain.

### Starter teams

Starter teams have a null `owner_id` and `snapshot.source` set to `starter`. They participate in voting and global rankings without appearing in personal profiles. Reapplying the roster file skips existing starter names, preserving their ratings and any withdrawals.

The 87 source rows cover nine generations. The import uses National Dex species for nicknames and alternate forms, picks the last listed evolution and keeps the first occurrence of each six-species set. Seven rows repeat an earlier lineup. Liko has five members and needs a sixth before inclusion. Tobias includes Mewtwo, marked unconfirmed in the source.

### Behavior and limits

The daily goal is 20 votes. The bar counts saved votes since midnight in the browser's time zone and refreshes after a confirmed vote, at local midnight and when the tab becomes visible. Skips and duplicate submissions add nothing. Voting stays open after reaching the goal.

Rank requires at least two active teams outside the voter's account. Each pair accepts one vote per identity, independent of display order. Skipping leaves the pair eligible later. Underexposed teams receive extra chances to appear. Matchups expire after 15 minutes. Percentages use votes for that specific pair. Global ranks include all published teams, with equal ratings sharing a rank. Elo starts at 1,000 and uses K = 32 and a 400-point scale.

Each published snapshot stays fixed. Unpublishing retires its rating and removes it from matchmaking. Republishing starts a new record. Share links contain a copy that remains accessible after unpublishing.

Guest sessions and Google accounts are separate. Clearing browser storage can create a new guest identity. Before a wide launch, add abuse monitoring, rate limits and moderation for public names. The migration tests use embedded PostgreSQL with stand-ins for Supabase roles and users.

## Hosting

Deploy the contents of `build/`, including the generated `_headers` file. If your host ignores that file, configure the listed response headers for all paths in the host's settings. The HTML fallback enforces resource restrictions and referrer privacy. Framing protection, MIME sniffing prevention, and browser permission restrictions require HTTP headers.
