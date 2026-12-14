import React, { useEffect, useRef, useState } from "react";
import { DexEntry, fetchPokemonList, Pokemon, regions } from "./api";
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

function PokemonPickerModal({ open, onClose, onPick, list, setList }: {
  list: DexEntry[] | null;
  setList: (list: DexEntry[]) => void;
  open: boolean;
  onClose: () => void;
  onPick: (pokemon: Pokemon) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [generation, setGeneration] = useState("");
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    setQuery("");
    setType("");
    setGeneration("");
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
  }, [open, list, attempt, setList]);

  if (!open) return null;
  const search = query.trim().toLowerCase().replace(/-/g, " ");
  const types = Array.from(new Set(list?.flatMap(p => p.types))).sort();
  const matches = list?.filter(p =>
    (!type || p.types.includes(type)) &&
    (!generation || p.generation === Number(generation)) &&
    (p.name.toLowerCase().includes(search) || p.id === Number(search.replace(/^#/, "")))
  ) ?? [];
  return (
    <dialog ref={dialog} className="modal" aria-labelledby="picker-title"
      onCancel={event => { event.preventDefault(); onClose(); }}>
      <h2 id="picker-title">Pick a Pokémon</h2>
      {failed ? (
        <div role="alert">
          Couldn’t load Pokémon. <button onClick={() => setAttempt(a => a + 1)}>Retry</button>
        </div>
      ) : list ? (
        <>
          <div className="filters">
            <input type="search" placeholder="Name or number" aria-label="Search Pok?mon"
              value={query} onChange={event => setQuery(event.target.value)} />
            <select aria-label="Type" value={type} onChange={event => setType(event.target.value)}>
              <option value="">All types</option>
              {types.map(t => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
            </select>
            <select aria-label="Generation" value={generation} onChange={event => setGeneration(event.target.value)}>
              <option value="">All generations</option>
              {regions.map((region, i) => (
                <option key={region} value={i + 1}>{region} (Gen {i + 1})</option>
              ))}
            </select>
          </div>
          <div className="pokemon-choices" key={JSON.stringify([search, type, generation])}>
            {!matches.length && <p role="status">No Pok?mon match these filters.</p>}
            {matches.map(pokemon => (
              <button key={pokemon.id} onClick={() => onPick(pokemon)}>
                <img loading="lazy" src={pokemon.imageUrl} alt="" width="60" height="60" />
                {pokemon.name}
              </button>
            ))}
          </div>
        </>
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
    if (persist([...savedTeams, { name, team }])) {
      setSelectedName(name);
      setTeamName("");
    }
  }

  function deleteTeam(name: string) {
    if (window.confirm(`Are you sure you want to delete "${name}"?`)) {
      if (persist(savedTeams.filter(t => t.name !== name))) setSelectedName("");
    }
  }

  const [list, setList] = useState<DexEntry[] | null>(null);
  const [current, setCurrent] = useState<Pokemon>({
    id: 25, name: "Pikachu", imageUrl: "/pikachu.png"
  });
  const [browsing, setBrowsing] = useState(false);
  const [browseError, setBrowseError] = useState(false);
  const [selectedName, setSelectedName] = useState("");
  const emptySlot = team.indexOf(null);

  async function browse(step: number) {
    setBrowsing(true);
    setBrowseError(false);
    try {
      const entries = list ?? await fetchPokemonList();
      setList(entries);
      const index = entries.findIndex(p => p.id === current.id);
      setCurrent(entries[(index + step + entries.length) % entries.length]);
    } catch {
      setBrowseError(true);
    } finally {
      setBrowsing(false);
    }
  }

  function place(pokemon: Pokemon, slot: number) {
    setTeam(team.map((member, i) => i === slot ? pokemon : member));
    setCurrent(pokemon);
    setActiveSlot(null);
    setSelectedName("");
    setBrowseError(false);
  }

  return (
    <main className="dex">
      <section className="reader">
        <header>
          <div className="lens" aria-hidden="true" />
          <div className="lights" aria-hidden="true"><i /><i /><i /></div>
          <h1>Pokédex</h1>
        </header>
        <div className="reader-body">
          <div className="bezel">
            <div className="display" aria-live="polite">
              <div className="readout"><span>No. {String(current.id).padStart(3, "0")}</span><i className="signal" /></div>
              <img src={current.imageUrl} alt={current.name} />
              <strong>{current.name}</strong>
            </div>
            <div className="bezel-bottom"><i /><div className="speaker" /></div>
          </div>
          <div className="controls">
            <div className="dpad">
              {[[0,-10],[1,-1],[2,1],[3,10]].map(([i, step]) => (
                <button key={step} disabled={browsing || activeSlot !== null}
                  aria-label={["Back 10", "Previous Pokémon", "Next Pokémon", "Forward 10"][i]}
                  onClick={() => browse(step)}>{["▲","◀","▶","▼"][i]}</button>
              ))}
            </div>
            <div className="actions">
              <button className="add" disabled={emptySlot < 0 || browsing}
                onClick={() => place(current, emptySlot)}>
                {emptySlot < 0 ? "Team full" : "+ Add to team"}
              </button>
              <button className="browse" disabled={browsing} onClick={() => setActiveSlot(-1)}>Browse Pokémon</button>
            </div>
          </div>
          {browseError && <p role="alert">Couldn’t load Pokémon. Try the controls again.</p>}
        </div>
      </section>
      <div className="hinge" aria-hidden="true"><i /><i /></div>
      <section className="panel">
        <div className="roster">
          <h2><i className="ball" />My team <span>{team.filter(Boolean).length} / 6</span></h2>
          <div className="slots">
            {team.map((pokemon, idx) => (
              <button key={idx} className="slot" disabled={browsing}
                aria-label={`Slot ${idx + 1}, ${pokemon?.name ?? "empty"}`}
                onClick={() => setActiveSlot(idx)}>
                <small>0{idx + 1}</small>
                {pokemon ? <><img src={pokemon.imageUrl} alt="" /><span>{pokemon.name}</span></> : <b>+</b>}
              </button>
            ))}
          </div>
        </div>
        <form onSubmit={event => { event.preventDefault(); saveTeam(); }}>
          <input aria-label="Team name" placeholder="Team name" value={teamName}
            onChange={event => setTeamName(event.target.value)} />
          <button>Save Team</button>
        </form>
        {storageError && <p role="alert">{storageError}</p>}
        <div className="library">
          <h2>Saved teams</h2>
          <div className="load">
            <select aria-label="Load a saved team" value={selectedName} onChange={event => {
              const selected = savedTeams.find(t => t.name === event.target.value);
              if (selected) {
                setTeam(selected.team);
                setSelectedName(selected.name);
                const first = selected.team.find(p => p);
                if (first) setCurrent(first);
              }
            }}>
              <option value="" disabled>{savedTeams.length ? "Select a team" : "No saved teams"}</option>
              {savedTeams.map(t => <option key={t.name} value={t.name}>{t.name}</option>)}
            </select>
            <button disabled={!selectedName} aria-label={selectedName ? `Delete ${selectedName}` : "Delete team"}
              onClick={() => deleteTeam(selectedName)}><i className="trash" /></button>
          </div>
        </div>
      </section>
      <PokemonPickerModal open={activeSlot !== null} onClose={() => setActiveSlot(null)}
        list={list} setList={setList} onPick={pokemon => {
          if (activeSlot === -1) {
            setCurrent(pokemon);
            setActiveSlot(null);
            setBrowseError(false);
          } else if (activeSlot !== null) place(pokemon, activeSlot);
        }} />
    </main>
  );
}

export default App;