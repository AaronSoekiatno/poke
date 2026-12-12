import React, { useEffect, useRef, useState } from "react";
import { fetchPokemonList, Pokemon } from "./api";
import "./App.css";

type Team = (Pokemon | null)[];
type SavedTeam = { name: string; team: Team };

function readTeams(): SavedTeam[] {
  const raw = localStorage.getItem("pokemonTeams");
  if (!raw) return [];
  const entries: unknown = JSON.parse(raw);
  if (!Array.isArray(entries)) return [];
  return entries.filter(entry =>
    entry && typeof entry.name === "string" && entry.name.trim() &&
    Array.isArray(entry.team) && entry.team.length === 6 &&
    entry.team.every((p: Pokemon | null) => p === null ||
      (p && Number.isInteger(p.id) && typeof p.name === "string" && typeof p.imageUrl === "string"))
  );
}

function loadTeams(): SavedTeam[] {
  try {
    return readTeams();
  } catch {
    return [];
  }
}

function PokemonPickerModal({ open, onClose, onPick }: {
  open: boolean;
  onClose: () => void;
  onPick: (pokemon: Pokemon) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<Pokemon[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => element.close();
  }, [open]);

  useEffect(() => {
    if (!open || list) return;
    const controller = new AbortController();
    setFailed(false);
    fetchPokemonList(controller.signal).then(pokemon => {
      if (!controller.signal.aborted) setList(pokemon);
    }).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [open, list, attempt]);

  if (!open) return null;
  return (
    <dialog ref={dialog} className="modal" aria-labelledby="picker-title"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <h2 id="picker-title">Pick a Pokémon</h2>
      {failed ? (
        <div role="alert">
          Couldn’t load Pokémon. <button onClick={() => setAttempt(a => a + 1)}>Retry</button>
        </div>
      ) : list ? (
        <div className="pokemon-choices">
          {list.map(pokemon => (
            <button key={pokemon.id} onClick={() => onPick(pokemon)}>
              <img src={pokemon.imageUrl} alt="" width="60" height="60" />
              {pokemon.name}
            </button>
          ))}
        </div>
      ) : <p role="status">Loading...</p>}
      <button onClick={onClose}>Close</button>
    </dialog>
  );
}

function App() {
  const [team, setTeam] = useState<Team>(Array(6).fill(null));
  const [savedTeams, setSavedTeams] = useState<SavedTeam[]>(loadTeams);
  const [activeSlot, setActiveSlot] = useState<number | null>(null);
  const [teamName, setTeamName] = useState("");
  const [storageError, setStorageError] = useState("");

  function persist(teams: SavedTeam[]) {
    try {
      localStorage.setItem("pokemonTeams", JSON.stringify(teams));
      setSavedTeams(teams);
      setStorageError("");
      return true;
    } catch {
      setStorageError("Couldn’t update saved teams. Check your browser storage and try again.");
      return false;
    }
  }

  function saveTeam() {
    const name = teamName.trim();
    if (!name) return window.alert("Please enter a team name");
    if (savedTeams.some(t => t.name.toLowerCase() === name.toLowerCase())) {
      return window.alert("A team with this name already exists");
    }
    if (persist([...savedTeams, { name, team }])) setTeamName("");
  }

  function deleteTeam(name: string) {
    if (window.confirm(`Are you sure you want to delete "${name}"?`)) {
      persist(savedTeams.filter(t => t.name !== name));
    }
  }

  return (
    <main className="app-container">
      <h1 className="main-title">Pokémon Team Lobby</h1>
      <div className="lobby-sidebar-row">
        <div className="lobby">
          <div className="team-slots">
            {team.map((pokemon, idx) => (
              <button key={idx} className={pokemon ? "slot" : "slot empty"}
                aria-label={`Slot ${idx + 1}, ${pokemon?.name ?? "empty"}`}
                onClick={() => setActiveSlot(idx)}>
                {pokemon && <img src={pokemon.imageUrl} alt="" />}
                <span>{pokemon?.name ?? "+"}</span>
              </button>
            ))}
          </div>
        </div>
        <aside className="sidebar">
          <h2>Saved Teams</h2>
          <select aria-label="Load a saved team" value="" onChange={event => {
            const selected = savedTeams.find(t => t.name === event.target.value);
            if (selected) setTeam(selected.team);
          }}>
            <option value="" disabled>Select a team</option>
            {savedTeams.map(t => <option key={t.name}>{t.name}</option>)}
          </select>
          <form className="save-team" onSubmit={event => { event.preventDefault(); saveTeam(); }}>
            <input type="text" aria-label="Team name" placeholder="Team name" value={teamName}
              onChange={event => setTeamName(event.target.value)} />
            <button>Save Team</button>
          </form>
          {storageError && <p role="alert">{storageError}</p>}
          <ul className="saved-teams-list">
            {savedTeams.map(t => (
              <li key={t.name} className="saved-team-item">
                <span>{t.name}</span>
                <button className="delete-team-btn" aria-label={`Delete ${t.name}`}
                  onClick={() => deleteTeam(t.name)}>🗑️</button>
              </li>
            ))}
          </ul>
        </aside>
      </div>
      <div className="team-display">
        <div className="team-pokemon-grid">
          {team.map((pokemon, idx) => pokemon && (
            <div key={idx} className="team-pokemon-item">
              <img src={pokemon.imageUrl} alt={pokemon.name} />
            </div>
          ))}
        </div>
      </div>
      <PokemonPickerModal open={activeSlot !== null} onClose={() => setActiveSlot(null)}
        onPick={pokemon => {
          setTeam(team.map((slot, idx) => idx === activeSlot ? pokemon : slot));
          setActiveSlot(null);
        }} />
    </main>
  );
}

export default App;
