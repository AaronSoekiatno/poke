import type { Trainer } from "./trainer";

export async function portraitFile(field: HTMLElement, scene: string, name: string, avatarWidth: number, custom?: Trainer) {
  const renderer = await import("./renderPortrait");
  return renderer.portraitFile(field, scene, name, avatarWidth, custom);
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
