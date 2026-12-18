export function SiteHeader() {
  return (
    <header className="site-header">
      <div className="site-bar">
        <a href="#build" className="brand">
          <img src="/mark.svg" alt="" width="44" height="44" />
          <span>ratemy<span>poké</span></span>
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
