import { useRef } from "react";

export function SiteHeader() {
  const guide = useRef<HTMLDialogElement>(null);

  return (
    <header className="site-header">
      <div className="site-bar">
        <a href="#build" className="brand">
          <img src="/mark.svg" alt="" width="44" height="44" />
          <span>ratemy<span>poké</span></span>
        </a>
        <button className="guide-button" aria-haspopup="dialog" onClick={() => guide.current?.showModal()}>
          <span aria-hidden="true">?</span> Quick guide
        </button>
      </div>
      <dialog ref={guide} className="guide" aria-labelledby="guide-title">
        <h2 id="guide-title">Quick guide</h2>
        <ol>
          <li>Choose a slot on the Pokédex to find a Pokémon. You can add up to six.</li>
          <li>Browse formations below the portrait. Smart places Flying types overhead. Shuffle varies the current formation.</li>
          <li>Drag Pokémon or use the arrow keys for a Custom layout. Hold Shift for bigger steps. Shuffling a Custom layout starts from Smart.</li>
          <li>Open the team name menu and choose <strong>Save Team</strong>. Your teams stay in this browser.</li>
        </ol>
        <button onClick={() => guide.current?.close()}>Got it</button>
      </dialog>
    </header>
  );
}
