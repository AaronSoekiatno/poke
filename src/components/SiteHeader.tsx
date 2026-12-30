import type { User } from "@supabase/supabase-js";
import { useState, type MouseEvent } from "react";
import { playHandheld } from "../services/handheldAudio";
import { SettingsMenu } from "./SettingsMenu";
import { SessionStatus } from "./Account";

export type Page = "customize" | "rank" | "profile";

interface HeaderProps {
  recovery: boolean;
  finishRecovery: () => void;
  page: Page;
  user: User | null;
  onNavigate: (page: Page) => void;
  onSession: (user: User | null, recovery?: boolean) => void;
}

export function SiteHeader({ recovery, finishRecovery, page, user, onNavigate, onSession }: HeaderProps) {
  const [refreshing, setRefreshing] = useState(false);
  const tabs: Page[] = ["rank", "customize", "profile"];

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
          <span>ratemy<span>poké</span></span>
        </a>
        <nav className="site-nav" aria-label="Main navigation">
          {tabs.map(tab =>
            <button type="button" key={tab} aria-current={page === tab ? "page" : undefined}
              onClick={() => onNavigate(tab)}>{tab[0].toUpperCase() + tab.slice(1)}</button>)}
          {user && !user.is_anonymous && <SettingsMenu key={user.id} user={user}
            recovery={recovery} finishRecovery={finishRecovery} onSignedOut={() => onNavigate("profile")} />}
          <SessionStatus ranking={page !== "profile"} user={user} onSession={onSession} />
        </nav>
      </div>
    </header>
  );
}
