import { useLayoutEffect, useRef, useState } from "react";
import { readLibrary } from "../services/teamStorage";
import type { useTeam } from "../hooks/useTeam";

export type TeamMenuProps = ReturnType<typeof useTeam>["menu"];

const icons = {
  rename: "M4 16 16 4l4 4L8 20H4zM13 7l4 4",
  save: "M4 3h13l4 4v14H3V3zM8 3v6h8V3M7 21v-8h10v8",
  add: "M12 4v16M4 12h16",
  delete: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7",
  check: "M4 12l5 5L20 6",
  cancel: "M5 5l14 14M5 19 19 5",
};

function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" width="19" height="19" fill="none"
      stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={icons[name]} />
    </svg>
  );
}

export type MenuState = "open" | "rename" | "save" | null;
export interface MenuControls {
  menuState: MenuState;
  setMenuState: (state: MenuState) => void;
}

export function TeamMenu({ owner, loading, importGuest, requestSave, menuState, setMenuState, selectedName, savedTeams, dirty, isSaved, nameError,
  newTeam, renameTeam, saveTeam, loadTeam, deleteTeam }: TeamMenuProps & MenuControls & { requestSave?: () => void }) {
  const open = menuState === "open";
  const editing = open ? null : menuState;
  const [teamName, setTeamName] = useState(menuState === "save" ? selectedName : "");
  const imports = open && owner ? readLibrary().teams : [];
  const [error, setError] = useState("");
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const restoreFocus = useRef(false);

  useLayoutEffect(() => {
    // The builder is inert until the account's saved names are available.
    if (loading) return;
    if (open) {
      trigger.current?.focus();
    } else if (editing) {
      input.current?.focus();
      input.current?.select();
    } else if (restoreFocus.current) {
      trigger.current?.focus();
      restoreFocus.current = false;
    }
  }, [editing, open, loading]);

  useLayoutEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!menu.current?.contains(event.target as Node)) setMenuState(null);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open, setMenuState]);

  function close() {
    restoreFocus.current = true;
    setTeamName("");
    setError("");
    setMenuState(null);
  }

  function edit(mode: "rename" | "save") {
    setError("");
    setTeamName(selectedName);
    setMenuState(mode);
  }

  function closeOnSuccess(result: boolean | Promise<boolean>) {
    if (typeof result === "boolean") {
      if (result) close();
    } else void result.then(success => { if (success) close(); });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const message = nameError(teamName);
    if (message) {
      setError(message);
      input.current?.focus();
      return;
    }
    closeOnSuccess(editing === "save" ? saveTeam(teamName) : renameTeam(teamName));
  }

  if (editing) return (
    <form className="team-editor" onSubmit={submit} onKeyDown={event => {
      if (event.key === "Escape") close();
    }}>
      <input ref={input} aria-label="Team name" placeholder="Team name" value={teamName}
        aria-invalid={!!error} onChange={event => { setTeamName(event.target.value); setError(""); }} />
      <button aria-label={editing === "save" ? "Save Team" : "Confirm rename"}><Icon name="check" /></button>
      <button type="button" aria-label="Cancel" onClick={close}><Icon name="cancel" /></button>
      {error && <span role="alert">{error}</span>}
    </form>
  );

  return (
    <div className="save-menu" ref={menu} onKeyDown={event => {
      if (open && event.key === "Escape") close();
    }}>
      <h2>
        <button ref={trigger} aria-expanded={open} onClick={() => setMenuState(open ? null : "open")}
          aria-description={dirty ? "Unsaved changes" : undefined}>
          <span>{selectedName || "Untitled Team"}</span>
          {dirty && <i aria-hidden="true" />}
        </button>
      </h2>
      {open && (
        <div className="team-options">
          <button onClick={() => edit("rename")}><Icon name="rename" />Rename Team</button>
          <button aria-haspopup={requestSave ? "dialog" : undefined} onClick={() => {
            if (requestSave) { close(); requestSave(); }
            else if (!selectedName) edit("save");
            else closeOnSuccess(saveTeam());
          }}><Icon name="save" />Save Team</button>
          <button onClick={() => { newTeam(); close(); }}><Icon name="add" />New Team</button>
          {savedTeams.length > 0 && <h2>{owner ? "Cloud saves" : "Saved teams"}</h2>}
          {savedTeams.length > 0 && <div className="saved-list">
            {savedTeams.map(({ name }) => (
              <button key={name} aria-current={name === selectedName}
                onClick={() => { loadTeam(name); close(); }}>
                {name === selectedName && <Icon name="check" />}
                {name}
              </button>
            ))}
          </div>}
          {imports.length > 0 && <details>
            <summary>Import from this browser</summary>
            <p>Open a guest team, then save it to your account.</p>
            {imports.map(team => <button key={team.name} onClick={() => {
              importGuest(team);
              close();
            }}>{team.name}</button>)}
          </details>}
          <button className="delete-team" disabled={!isSaved} onClick={() => { deleteTeam(); close(); }}>
            <Icon name="delete" />Delete Team
          </button>
        </div>
      )}
    </div>
  );
}
