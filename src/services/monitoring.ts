import { client } from "./auth";

type Category = "render" | "script" | "promise" | "chunk";
const reported = new Set<Category>();

// One event per category per page. Do not collect messages, stack traces, URLs or form values.
export async function countError(kind: Category) {
  if (!import.meta.env.PROD || !client || reported.has(kind)) return;
  reported.add(kind);
  try {
    await client.rpc("count_client_error", { p_kind: kind });
  } catch {
    // Telemetry must not cause more errors when offline.
  }
}

export function monitorErrors() {
  window.addEventListener("error", () => void countError("script"));
  window.addEventListener("unhandledrejection", () => void countError("promise"));
  window.addEventListener("vite:preloadError", () => void countError("chunk"));
}
