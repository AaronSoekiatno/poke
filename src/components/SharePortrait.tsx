import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { downloadPortrait } from "../services/exportPortrait";

const shareKey = "pokemonGuestShare.v1";
let usedInMemory = false;

function usedFreeShare() {
  try { return usedInMemory || localStorage.getItem(shareKey) === "1"; }
  catch { return usedInMemory; }
}

function recordFreeShare() {
  try { localStorage.setItem(shareKey, "1"); }
  catch { usedInMemory = true; }
}

interface ShareProps {
  renderFile: () => Promise<File>;
  onLimit?: () => void;
}

export function SharePortrait({ renderFile, onLimit, resume = false }: ShareProps & { resume?: boolean }) {
  const [open, setOpen] = useState(resume);
  const sharing = useRef(false);

  function canShare() {
    if (!onLimit) return true;
    if (sharing.current) return false;
    if (!usedFreeShare()) return true;
    setOpen(false);
    onLimit();
    return false;
  }

  async function runShare(action: () => Promise<void>) {
    if (!canShare()) return;
    sharing.current = true;
    try {
      await action();
      if (onLimit) recordFreeShare();
    } finally {
      sharing.current = false;
    }
  }

  return <>
    <button type="button" className="landing-button share-action" aria-haspopup="dialog" onClick={() => {
      if (canShare()) setOpen(true);
    }}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
        <circle cx="6" cy="12" r="3" /><circle cx="18" cy="5" r="3" /><circle cx="18" cy="19" r="3" />
        <path d="m9 10 6-4M9 14l6 4" />
      </svg>
      Share
    </button>
    {open && createPortal(
      <ShareDialog renderFile={renderFile} close={() => setOpen(false)} runShare={runShare} />, document.body
    )}
  </>;
}

function ShareDialog({ renderFile, close, runShare }: ShareProps & {
  close: () => void;
  runShare: (action: () => Promise<void>) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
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

  async function share(image: File) {
    try {
      await runShare(() => navigator.share({ files: [image] }));
    } catch {
      // Canceling the share sheet leaves the dialog open.
    }
  }

  async function copyImage(image: File) {
    try {
      await runShare(async () => {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": image })]);
        setFeedback("Graphic copied.");
      });
    } catch {
      setFeedback("Couldn’t copy the graphic. Try downloading it instead.");
    }
  }

  return (
    <dialog ref={dialog} className="guide share-dialog" aria-labelledby="share-title" onClose={close}>
      <header>
        <h2 id="share-title">Share your team</h2>
        <button type="button" aria-label="Close" onClick={() => dialog.current?.close()}>×</button>
      </header>
      {file && <div>
        {typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) &&
          <button type="button" onClick={() => share(file)}>Share</button>}
        {typeof ClipboardItem !== "undefined" && typeof navigator.clipboard?.write === "function" &&
          <button type="button" onClick={() => copyImage(file)}>Copy</button>}
        <button type="button" onClick={() => downloadPortrait(file)}>Download Desktop wallpaper</button>
      </div>}
      {slow && !graphicFailed && !file && <p role="status">Preparing graphic…</p>}
      {graphicFailed && <p role="alert">The graphic could not load. Close and try again.</p>}
      {feedback && <p role="status">{feedback}</p>}
    </dialog>
  );
}
