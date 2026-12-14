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

function FilterDropdown({ label, options, value, onChange }: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const id = React.useId();
  const menu = useRef<HTMLDivElement>(null);
  const selected = options.findIndex(option => option.value === value);
  const [active, setActive] = useState<number | null>(null);
  const expanded = active !== null;

  useEffect(() => {
    if (active !== null) menu.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  function choose(index: number) {
    onChange(options[index].value);
    setActive(null);
  }

  function handleKey(event: React.KeyboardEvent) {
    const index = active ?? selected;
    switch (event.key) {
      case "ArrowDown": setActive(Math.min(index + 1, options.length - 1)); break;
      case "ArrowUp": setActive(Math.max(index - 1, 0)); break;
      case "Home": setActive(0); break;
      case "End": setActive(options.length - 1); break;
      case "Escape":
        if (!expanded) return;
        setActive(null);
        break;
      case "Enter":
      case " ":
        if (active === null) setActive(selected);
        else choose(active);
        break;
      default: return;
    }
    event.preventDefault();
  }

  return (
    <div className="filter-dropdown">
      <button role="combobox" aria-label={label} aria-expanded={expanded}
        aria-controls={id} aria-activedescendant={expanded ? `${id}-${active}` : undefined}
        onClick={() => setActive(expanded ? null : selected)}
        onBlur={() => setActive(null)} onKeyDown={handleKey}>
        {options[selected].label}
      </button>
      {expanded && (
        <div ref={menu} id={id} role="listbox" aria-label={label}
          onMouseDown={event => event.preventDefault()}>
          {options.map((option, index) => (
            <div key={option.value} id={`${id}-${index}`} role="option"
              aria-selected={index === selected} className={index === active ? "active" : ""}
              onClick={() => choose(index)}>
              {option.label}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function TypeBadges({ types }: { types: string[] }) {
  return (
    <span className="type-badges">
      {types.map(type => <span key={type} className={`type-${type}`}>{type}</span>)}
    </span>
  );
}

function PokemonPickerModal({ open, onClose, onPick, list, setList, blockedIds }: {
  blockedIds: Set<number>;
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
            <input type="search" placeholder="Search Pokémon" aria-label="Search Pok?mon"
              value={query} onChange={event => setQuery(event.target.value)} />
            <FilterDropdown label="Type" value={type} onChange={setType} options={[
              { value: "", label: "All types" },
              ...types.map(t => ({ value: t, label: t[0].toUpperCase() + t.slice(1) }))
            ]} />
            <FilterDropdown label="Generation" value={generation} onChange={setGeneration} options={[
              { value: "", label: "All generations" },
              ...regions.map((region, i) => ({ value: String(i + 1), label: `${region} (Gen ${i + 1})` }))
            ]} />
          </div>
          <div className="pokemon-choices" key={JSON.stringify([search, type, generation])}>
            {!matches.length && <p role="status">No Pok?mon match these filters.</p>}
            {matches.map(pokemon => (
              <button key={pokemon.id} disabled={blockedIds.has(pokemon.id)}
                title={blockedIds.has(pokemon.id) ? "Already on team" : undefined}
                onClick={() => onPick(pokemon)}>
                <img loading="lazy" src={pokemon.imageUrl} alt="" width="60" height="60" />
                <span>{pokemon.name}</span>
                <TypeBadges types={pokemon.types} />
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
  const teamIds = new Set(team.flatMap(member => member ? [member.id] : []));
  const onTeam = teamIds.has(current.id);
  const currentTypes = list?.find(entry => entry.id === current.id)?.types ??
    (current.id === 25 ? ["electric"] : []);

  // Older saved teams contain only the ID, name and artwork.
  useEffect(() => {
    if (list || current.id === 25 || activeSlot !== null) return;
    const controller = new AbortController();
    fetchPokemonList(controller.signal).then(entries => {
      if (!controller.signal.aborted) setList(entries);
    }).catch(() => {
      if (!controller.signal.aborted) setBrowseError(true);
    });
    return () => controller.abort();
  }, [list, current.id, activeSlot]);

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
    if (slot < 0 || teamIds.has(pokemon.id)) return;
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
              <TypeBadges types={currentTypes} />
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
              <button className="add" disabled={onTeam || emptySlot < 0 || browsing}
                onClick={() => place(current, emptySlot)}>
                {onTeam ? "Already on team" : emptySlot < 0 ? "Team full" : "+ Add to team"}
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
          <h2><i className="ball" />My favorite lineup <span>{team.filter(Boolean).length} / 6</span></h2>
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
                setTeam(selected.team.map((member, index, members) =>
                  member && members.findIndex(p => p?.id === member.id) === index ? member : null
                ));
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
        blockedIds={activeSlot === -1 ? new Set() : teamIds}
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
