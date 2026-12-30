type Turnstile = {
  render: (element: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
};
declare global {
  interface Window { turnstile?: Turnstile }
}

let scriptReady: Promise<Turnstile> | undefined;
function loadWidget() {
  return scriptReady ??= new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    const timer = window.setTimeout(fail, 15000);
    function fail() {
      clearTimeout(timer);
      script.remove();
      scriptReady = undefined;
      reject(new Error("Verification unavailable"));
    }
    script.onerror = fail;
    script.onload = () => {
      clearTimeout(timer);
      if (window.turnstile) resolve(window.turnstile);
      else fail();
    };
    document.head.appendChild(script);
  });
}

// Supabase verifies each single-use token. Never ship the secret key.
export async function captchaToken() {
  const sitekey = import.meta.env.VITE_TURNSTILE_SITE_KEY;
  if (!sitekey) return undefined;
  const widget = await loadWidget();
  const dialog = document.createElement("dialog");
  dialog.className = "guide verification";
  dialog.setAttribute("aria-label", "Verify your connection");
  document.body.appendChild(dialog);
  let timer: number | undefined;
  let id: string | undefined;
  try {
    return await new Promise<string>((resolve, reject) => {
      const fail = () => reject(new Error("Verification incomplete"));
      timer = window.setTimeout(fail, 90000);
      dialog.oncancel = fail;
      id = widget.render(dialog, {
        sitekey, appearance: "interaction-only", size: "flexible",
        callback: resolve, "error-callback": fail, "expired-callback": fail,
        "before-interactive-callback": () => dialog.showModal(),
      });
    });
  } finally {
    clearTimeout(timer);
    if (id) widget.remove(id);
    dialog.remove();
  }
}
