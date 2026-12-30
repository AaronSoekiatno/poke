import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { downloadPortrait } from "../services/exportPortrait";
import { teamLink, type SharedTeam } from "../services/teamLink";

export function SharePortrait({ snapshot, renderFile }: { snapshot: SharedTeam; renderFile: () => Promise<File> }) {
  const [open, setOpen] = useState(false);
  return <>
    <button type="button" className="landing-button share-action" aria-haspopup="dialog" onClick={() => setOpen(true)}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
        <circle cx="6" cy="12" r="3" /><circle cx="18" cy="5" r="3" /><circle cx="18" cy="19" r="3" />
        <path d="m9 10 6-4M9 14l6 4" />
      </svg>
      Share
    </button>
    {open && createPortal(
      <ShareDialog snapshot={snapshot} renderFile={renderFile} close={() => setOpen(false)} />, document.body
    )}
  </>;
}

function ShareDialog({ snapshot, renderFile, close }: {
  snapshot: SharedTeam; renderFile: () => Promise<File>; close: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [url] = useState(() => teamLink(snapshot));
  const [file, setFile] = useState<File>();
  const [slow, setSlow] = useState(false);
  const [graphicFailed, setGraphicFailed] = useState(false);
  const [feedback, setFeedback] = useState("");
  const prepare = useRef(renderFile);
  const pending = useRef<Promise<File> | null>(null);

  useEffect(() => {
    dialog.current?.showModal();
    // Prepare before the next click so native sharing still has user activation.
    pending.current ??= prepare.current();
    const timer = window.setTimeout(() => setSlow(true), 700);
    pending.current.then(setFile, () => setGraphicFailed(true)).finally(() => clearTimeout(timer));
    return () => clearTimeout(timer);
  }, []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback("Link copied.");
    } catch {
      input.current?.select();
      setFeedback("Copy the selected link manually.");
    }
  }

  async function share(data: ShareData) {
    try {
      await navigator.share(data);
    } catch {
      // The link and download actions remain available.
    }
  }

  async function copyImage(image: File) {
    try {
      await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
      setFeedback("Graphic copied.");
    } catch {
      setFeedback("Couldn’t copy the graphic. Try Download PNG.");
    }
  }

  const linkData = { title: snapshot.name || "My Pokémon team", url };
  return (
    <dialog ref={dialog} className="guide share-dialog" aria-labelledby="share-title" onClose={close}>
      <header>
        <h2 id="share-title">Share your team</h2>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
      </header>
      <p>Anyone with this link can open a copy of your team, including its name and layout.</p>
      <input ref={input} aria-label="Team link" readOnly value={url} onClick={event => event.currentTarget.select()} />
      <div>
        <button type="button" onClick={copyLink}>Copy team link</button>
        {typeof navigator.share === "function" && (typeof navigator.canShare !== "function" || navigator.canShare(linkData)) &&
          <button type="button" onClick={() => share(linkData)}>Share link</button>}
      </div>
      {file && <>
        <h3>Team graphic</h3>
        <div>
          {typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) &&
            <button type="button" onClick={() => share({ files: [file] })}>Share graphic</button>}
          {typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function" &&
            <button type="button" onClick={() => copyImage(file)}>Copy graphic</button>}
          <button type="button" onClick={() => downloadPortrait(file)}>Download PNG</button>
        </div>
      </>}
      {slow && !graphicFailed && !file && <p role="status">Preparing graphic…</p>}
      {graphicFailed && <p role="alert">The graphic could not load. You can still share the team link.</p>}
      {feedback && <p role="status">{feedback}</p>}
    </dialog>
  );
}
