import { useState } from "react";
import type { SavedTeam } from "../types";

interface SavedTeamsProps {
  savedTeams: SavedTeam[];
  selectedName: string;
  storageError: string;
  onSave: (name: string) => boolean;
  onLoad: (name: string) => void;
  onDelete: (name: string) => void;
}

export function SavedTeams({ savedTeams, selectedName, storageError, onSave, onLoad, onDelete }: SavedTeamsProps) {
  const [teamName, setTeamName] = useState("");

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (onSave(teamName)) setTeamName("");
  }

  return (
    <>
      <form onSubmit={submit}>
        <input aria-label="Team name" placeholder="Team name" value={teamName}
          onChange={event => setTeamName(event.target.value)} />
        <button>Save Team</button>
      </form>
      {storageError && <p role="alert">{storageError}</p>}
      <div className="library">
        <h2>Saved teams</h2>
        <div className="load">
          <select aria-label="Load a saved team" value={selectedName} onChange={event => onLoad(event.target.value)}>
            <option value="" disabled>{savedTeams.length ? "Select a team" : "No saved teams"}</option>
            {savedTeams.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}
          </select>
          <button disabled={!selectedName} aria-label={selectedName ? `Delete ${selectedName}` : "Delete team"}
            onClick={() => onDelete(selectedName)}><i className="trash" /></button>
        </div>
      </div>
    </>
  );
}
