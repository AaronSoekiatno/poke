import { trainerLayers, type Trainer } from "./trainer";
import { thumbnailTile, thumbnailUrl } from "./thumbnail";

async function loadImage(url: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return image;
}

export async function portraitFile(field: HTMLElement, scene: string, name: string, avatarWidth: number, custom?: Trainer) {
  const width = field.clientWidth;
  const height = field.clientHeight;
  const bounds = field.getBoundingClientRect();
  const sprites = Array.from(field.querySelectorAll<HTMLElement>(".member img, .member [data-thumbnail]"), image => {
    const member = image.parentElement!;
    member.getAnimations?.().forEach(animation => animation.finish());
    const rect = image.getBoundingClientRect();
    const id = Number(image.dataset.thumbnail);
    return {
      url: image instanceof HTMLImageElement ? image.src : thumbnailUrl(id),
      tile: id ? thumbnailTile(id) : null,
      airborne: member.dataset.airborne === "true",
      shadowCenter: parseFloat(member.style.getPropertyValue("--shadow-center")) / 100,
      x: rect.left - bounds.left - field.clientLeft,
      y: rect.top - bounds.top - field.clientTop,
      width: rect.width,
      height: rect.height,
      layer: Number(member.style.getPropertyValue("--layer")),
    };
  }).sort((a, b) => a.layer - b.layer);
  if (!width || !height || !sprites.length) throw new Error("The portrait is empty.");

  const base = import.meta.env.BASE_URL;
  const [background, trainer, ...images] = await Promise.all([
    loadImage(base + scene),
    custom ? null : loadImage(base + "trainer.svg"),
    ...sprites.map(sprite => loadImage(sprite.url)),
  ]);
  const canvas = document.createElement("canvas");
  const scale = 1400 / width;
  canvas.width = 1400;
  canvas.height = Math.round(height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable.");
  context.scale(scale, scale);
  context.drawImage(background, 0, 0, width, height);

  const shadow = (x: number, y: number, radiusX: number, radiusY: number, color: string) => {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    context.fill();
  };

  // Match the trainer and ground shadows to their placement in App.css.
  const trainerWidth = width * avatarWidth;
  const trainerHeight = trainerWidth * 96 / 56;
  const trainerTop = height * 0.74 - trainerHeight;
  shadow(width / 2, trainerTop + trainerHeight * 0.94, trainerWidth * 0.47, trainerHeight * 0.052, "#185b4c66");
  const trainerLeft = (width - trainerWidth) / 2;
  if (custom) {
    context.save();
    context.translate(trainerLeft, trainerTop);
    context.scale(trainerWidth / 56, trainerHeight / 96);
    for (const { fill, d } of trainerLayers(custom)) {
      context.fillStyle = fill;
      context.fill(new Path2D(d));
    }
    context.restore();
  } else if (trainer) {
    context.drawImage(trainer, trainerLeft, trainerTop, trainerWidth, trainerHeight);
  }

  sprites.forEach((sprite, i) => {
    const image = images[i];
    const { column, row, side } = sprite.tile ?? { column: 0, row: 0, side: 1 };
    const sw = image.naturalWidth / side;
    const sh = image.naturalHeight / side;
    const fit = Math.min(sprite.width / sw, sprite.height / sh);
    const drawWidth = sw * fit;
    const drawHeight = sh * fit;
    const center = sprite.x + sprite.width / 2;
    const bottom = sprite.y + sprite.height;
    if (!sprite.airborne) {
      shadow(center, bottom - sprite.height * sprite.shadowCenter, sprite.width * 0.36, sprite.height * 0.04, "#1c353c42");
    }
    context.drawImage(image, column * sw, row * sh, sw, sh,
      center - drawWidth / 2, bottom - drawHeight, drawWidth, drawHeight);
  });

  // Paint last in output pixels so even a corner sprite stays behind the wordmark.
  context.resetTransform();
  context.font = '900 28px "Courier New", monospace';
  context.textAlign = "right";
  context.lineJoin = "round";
  context.lineWidth = 6;
  context.strokeStyle = "#202a3b";
  const right = canvas.width - 22;
  const baseline = canvas.height - 25;
  const suffix = "poké";
  const split = right - context.measureText(suffix).width;
  context.strokeText("ratemy" + suffix, right, baseline);
  context.fillStyle = "#fff8dc";
  context.fillText("ratemy", split, baseline);
  context.fillStyle = "#ffda53";
  context.fillText(suffix, right, baseline);
  const creditRight = right - context.measureText("ratemy" + suffix).width - 11;
  context.font = 'bold 20px "Segoe UI", sans-serif';
  context.lineWidth = 5;
  context.fillStyle = "#fff8dc";
  context.strokeText("made on", creditRight, baseline);
  context.fillText("made on", creditRight, baseline);

  const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
  if (!blob) throw new Error("Could not encode the portrait.");
  const filename = name.replace(/[<>:"/\\|?*]/g, "-").trim() || "My Pokémon team";
  return new File([blob], filename + ".png", { type: "image/png" });
}

export function downloadPortrait(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
