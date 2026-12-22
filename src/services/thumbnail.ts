// Each sheet contains 5 × 5 high-density thumbnails in national number order.
export function thumbnailUrl(id: number) {
  return import.meta.env.BASE_URL + "thumbnails/v1/" + Math.floor((id - 1) / 25) + ".webp";
}

export function thumbnail(id: number) {
  const index = id - 1;
  const column = index % 5;
  const row = Math.floor(index / 5) % 5;
  return {
    backgroundImage: `url("${thumbnailUrl(id)}")`,
    backgroundPosition: `${column * 25}% ${row * 25}%`,
  };
}
