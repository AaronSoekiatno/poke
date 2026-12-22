# Pokédex

Browse 1,025 Pokémon across nine generations, filter by type or region, and save six-member teams in your browser.

Use Node.js 22.13+ on the 22.x line or Node.js 24. Run `npm ci` to install dependencies, then `npm start` to serve the app at [localhost:3000](http://localhost:3000).

- `npm test` runs the Vitest suite once. Use `npm run test:watch` during development.
- `npm run build` type-checks the project and creates a Vite production build in `build/`.
- `npm run preview` serves the production build locally.

The catalog lives in `public/pokemon.json`. The picker uses local WebP thumbnail sheets generated from the [PokéAPI sprites repository](https://github.com/PokeAPI/sprites). Selected Pokémon still load full-resolution artwork from that repository.

The sheets ship with the app. To refresh the artwork, change the version directory in `scripts/thumbnails.mjs` and `src/services/thumbnail.ts`, run `npm run thumbnails` with network access, and commit the new sheets. Browsers cache versioned sheets for up to a year.

## Team ranking and Supabase

Without project settings, **Rank** offers 15 demo matchups with six sample teams. Simulated votes stay in memory. Configuring Supabase switches the app to the live pool. A connection failure never substitutes demo results for live ones.

To enable the live pool, follow these steps.

1. Apply the SQL files in `supabase/migrations` in filename order, once each. If you already ran `20261221000100_ranking.sql`, run only `20261221000200_live_ranking.sql`. The second migration adds authenticated functions for publishing, withdrawing, voting, matchmaking and personal results.
2. Enable anonymous sign-ins and Google authentication. Register the Google provider callback URL shown by Supabase with the Google OAuth client. Keep the Google client secret in Supabase. Allow `http://localhost:3000/` and the production app URL as redirect destinations in Supabase.
3. Copy `.env.example` to `.env.local`. Set `VITE_SUPABASE_URL` to the project URL and `VITE_SUPABASE_PUBLISHABLE_KEY` to the public key beginning with `sb_publishable_`. Never use a secret or service role key. Restart Vite. Set the same values before building for production. For a custom Supabase domain, also allow its origin in the Vercel connect-src directive.
4. Sign in with Google, build a named team of six distinct Pokémon and publish it. Confirm the snapshot in **Profile**. Publish a second team under another name. Open **Rank** in a separate private browser session and vote as a guest. Return to the owner's profile by switching tabs inside the app to reload its stats. Verify one win and one loss, then unpublish a team and check that local saves remain.

### Behavior and limits

Rank requires at least two active teams outside the voter's account. Each pair accepts one vote per identity, independent of display order. Skipping leaves the pair eligible later. Underexposed teams receive extra chances to appear. Matchups expire after 15 minutes. Percentages use votes for that specific pair. Global ranks include all published teams, with equal ratings sharing a rank. Elo starts at 1,000 and uses K = 32 and a 400-point scale.

Each published snapshot stays fixed. Unpublishing retires its rating and removes it from matchmaking. Republishing starts a new record. Share links contain a copy that remains accessible after unpublishing.

Guest sessions and Google accounts are separate. Clearing browser storage can create a new guest identity. Before a wide launch, add abuse monitoring, rate limits and moderation for public names. The migration tests use embedded PostgreSQL with stand-ins for Supabase roles and users.

## Hosting

Deploy the contents of `build/`, including the generated `_headers` file. If your host ignores that file, configure the listed response headers for all paths in the host's settings. The HTML fallback enforces resource restrictions and referrer privacy. Framing protection, MIME sniffing prevention, and browser permission restrictions require HTTP headers.
