import { mkdir, readFile, writeFile } from "node:fs/promises";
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
async function buildSheet(index, entries) {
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

// Measure bottom padding once so portraits can align shadows without decoding artwork at runtime.
const offsets = [];
for (const [index, entries] of sheets) {
  if (!process.argv.includes("--offsets-only")) await buildSheet(index, entries);
  const alpha = await sharp(`${directory}/${index}.webp`).extractChannel("alpha").raw().toBuffer();
  for (const { id } of entries) {
    const slot = (id - 1) % count;
    const start = Math.floor(slot / side) * tile * size + (slot % side) * tile;
    for (let padding = 0; padding < tile; padding++) {
      const row = start + (tile - 1 - padding) * size;
      if (alpha.subarray(row, row + tile).some(value => value >= 128)) {
        offsets[id - 1] = Math.round(100 * padding / tile);
        break;
      }
    }
    if (offsets[id - 1] == null) throw new Error(`Empty thumbnail #${id}`);
  }
}
await writeFile("src/services/spritePadding.json", JSON.stringify(offsets) + "\n");
