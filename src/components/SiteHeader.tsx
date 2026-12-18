import { useState, type MouseEvent } from "react";
import { playHandheld } from "../services/handheldAudio";

export function SiteHeader() {
  const [refreshing, setRefreshing] = useState(false);

  function goHome(event: MouseEvent<HTMLAnchorElement>) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    if (refreshing) return;
    setRefreshing(true);
    const sound = playHandheld("title");
    const home = event.currentTarget.href;
    function navigate() {
      window.clearTimeout(fallback);
      if (sound) sound.onended = null;
      window.addEventListener("pageshow", () => setRefreshing(false), { once: true });
      window.location.assign(home);
    }
    // A suspended audio context may never fire ended.
    const fallback = window.setTimeout(navigate, sound ? 1050 : 480);
    if (sound) sound.onended = navigate;
  }

  return (
    <header className="site-header">
      <div className="site-bar">
        <a href={import.meta.env.BASE_URL} className="brand" onClick={goHome}>
          <img src="/mark.svg" alt="" width="44" height="44" />
          <span aria-live="polite">{refreshing ? "Refreshing…" : <>ratemy<span>poké</span></>}</span>
        </a>
        <nav className="site-nav" aria-label="Main navigation">
          <button type="button" onClick={() => document.getElementById("build")?.scrollIntoView()}>
            Customize
          </button>
          <button type="button" disabled>Rank</button>
        </nav>
      </div>
    </header>
  );
}
