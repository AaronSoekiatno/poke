# Pokédex

Browse 1,025 Pokémon across nine generations, filter by type or region, and save six-member teams in your browser.

Use Node.js 22.13+ on the 22.x line or Node.js 24. Run `npm ci` to install dependencies, then `npm start` to serve the app at [localhost:3000](http://localhost:3000).

- `npm test` runs the Vitest suite once. Use `npm run test:watch` during development.
- `npm run build` type-checks the project and creates a Vite production build in `build/`.
- `npm run preview` serves the production build locally.

The catalog lives in `public/pokemon.json`. The picker uses local WebP thumbnail sheets generated from the [PokéAPI sprites repository](https://github.com/PokeAPI/sprites). Selected Pokémon still load full-resolution artwork from that repository.

The sheets ship with the app. To refresh the artwork, change the version directory in `scripts/thumbnails.mjs` and `src/components/PokemonChoices.tsx`, run `npm run thumbnails` with network access, and commit the new sheets. Browsers cache versioned sheets for up to a year.

## Hosting

Deploy the contents of `build/`, including the generated `_headers` file. If your host ignores that file, configure the listed response headers for all paths in the host's settings. The HTML fallback enforces resource restrictions and referrer privacy. Framing protection, MIME sniffing prevention, and browser permission restrictions require HTTP headers.
