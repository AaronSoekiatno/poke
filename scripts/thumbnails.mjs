import { mkdir, readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import sharp from "sharp";

const catalog = JSON.parse(await readFile("public/pokemon.json", "utf8"));
const source = "https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork";
const directory = "public/thumbnails/v1";
const tile = 120;
const side = 5;
const count = side * side;
const size = tile * side;
await mkdir(directory, { recursive: true });

async function download(id) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(`${source}/${id}.png`, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await sharp(Buffer.from(await response.arrayBuffer()))
        .resize(tile, tile, { fit: "contain", background: "transparent" }).png().toBuffer();
    } catch (error) {
      if (attempt === 4) throw new Error(`Failed to resize artwork #${id}`, { cause: error });
      await wait(1000 * 2 ** attempt);
    }
  }
}

// Use the national number, so searching or sorting never changes the tile.
const sheets = Map.groupBy(catalog, ({ id }) => Math.floor((id - 1) / count));
for (const [index, entries] of sheets) {
  const tiles = [];
  for (let offset = 0; offset < entries.length; offset += 8) {
    tiles.push(...await Promise.all(entries.slice(offset, offset + 8).map(async ({ id }) => {
      const slot = (id - 1) % count;
      return { input: await download(id), left: (slot % side) * tile, top: Math.floor(slot / side) * tile };
    })));
  }
  await sharp({ create: { width: size, height: size, channels: 4, background: "transparent" } })
    .composite(tiles).webp({ quality: 84 }).toFile(`${directory}/${index}.webp`);
  console.log(`Created sheet ${index + 1} of ${sheets.size}`);
}
