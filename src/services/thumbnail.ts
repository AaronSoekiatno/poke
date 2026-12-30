// Each sheet contains 5 × 5 high-density thumbnails in national number order.
export function thumbnailUrl(id: number) {
  return import.meta.env.BASE_URL + "thumbnails/v1/" + Math.floor((id - 1) / 25) + ".webp";
}

export function thumbnailTile(id: number) {
  const index = id - 1;
  return { column: index % 5, row: Math.floor(index / 5) % 5, side: 5 };
}

export function thumbnail(id: number) {
  const { column, row } = thumbnailTile(id);
  return {
    backgroundImage: `url("${thumbnailUrl(id)}")`,
    backgroundPosition: `${column * 25}% ${row * 25}%`,
  };
}
