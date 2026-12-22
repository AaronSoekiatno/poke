import type { User } from "@supabase/supabase-js";
import { useState, type MouseEvent } from "react";
import { playHandheld } from "../services/handheldAudio";
import { Account } from "./Account";

export type Page = "customize" | "rank" | "profile";

interface HeaderProps {
  page: Page;
  user: User | null;
  onNavigate: (page: Page) => void;
  onSession: (user: User | null) => void;
}

export function SiteHeader({ page, user, onNavigate, onSession }: HeaderProps) {
  const [refreshing, setRefreshing] = useState(false);
  const tabs: Page[] = ["rank", "customize"];
  if (user && !user.is_anonymous) tabs.push("profile");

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
          {tabs.map(tab =>
            <button type="button" key={tab} aria-current={page === tab ? "page" : undefined}
              onClick={() => onNavigate(tab)}>{tab[0].toUpperCase() + tab.slice(1)}</button>)}
          <Account ranking={page !== "profile"} user={user} onSession={onSession} />
        </nav>
      </div>
    </header>
  );
}
