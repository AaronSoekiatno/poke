import { useCallback, useEffect, useRef, useState } from "react";
import { changeLibrary, clearDraft, conflictMessage, damagedMessage, loadDraft, readLibrary, storageKey, storeDraft } from "../services/teamStorage";
import type { Pokemon, SavedTeam, Team } from "../types";
import { names, smart, type Formation } from "../services/formations";
import { backgrounds, type SharedTeam } from "../services/teamLink";
import { isTrainer, type Trainer } from "../services/trainer";

export function useTeam(link?: SharedTeam) {
  const [source] = useState(() => link ? location.hash : "");
  const [draft] = useState(() => loadDraft(source));
  const initial = draft ?? link;
  const [team, setTeam] = useState<Team>(() => initial?.team ?? Array(6).fill(null));
  const [formation, setFormation] = useState<Formation | null>(initial ? initial.formation : smart);
  const [avatarSize, setAvatarSize] = useState(initial?.avatarSize ?? 90);
  const [trainer, setTrainer] = useState(initial?.trainer);
  const [scene, setScene] = useState(initial?.scene ?? 0);
  const [library, setLibrary] = useState(readLibrary);
  const savedTeams = library.teams;
  const [base, setBase] = useState(() => draft?.base ?? (draft && !link
    ? savedTeams.find(t => t.name === draft.name) : undefined));
  useEffect(() => {
    function refresh(event: StorageEvent) {
      if (event.key === storageKey || event.key === null) setLibrary(readLibrary());
    }
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, []);
  const [selectedName, setSelectedName] = useState(() => {
    const name = initial?.name.trim() ?? "";
    if (draft && !link && savedTeams.some(t => t.name === name)) return name;
    return savedTeams.some(t => t.name.toLowerCase() === name.toLowerCase()) ? "" : name;
  });
  const [shared, setShared] = useState(!!link);
  const [dirty, setDirty] = useState(!!draft);
  const [locked, setLocked] = useState(false);
  const stale = !!base && !savedTeams.some(t => JSON.stringify(t) === JSON.stringify(base));
  const isSaved = !!base && !stale;
  const [storageError, setStorageError] = useState("");
  const [draftFailed, setDraftFailed] = useState(false);
  const lastDraft = useRef<{ source: string; raw: string } | null>(null);
  const discardDraft = useCallback(() => {
    try {
      if (lastDraft.current) clearDraft(lastDraft.current.source, lastDraft.current.raw);
      lastDraft.current = null;
      setDraftFailed(false);
    } catch {
      setDraftFailed(true);
    }
  }, []);

  useEffect(() => {
    if (!dirty) {
      discardDraft();
      return;
    }
    const origin = shared ? source : "";
    try {
      const raw = storeDraft(origin, { base, name: selectedName, team, formation, avatarSize, trainer, scene });
      lastDraft.current = { source: origin, raw };
      setDraftFailed(false);
    } catch {
      setDraftFailed(true);
    }
  }, [base, dirty, shared, source, selectedName, team, formation, avatarSize, trainer, scene, discardDraft]);

  const teamIds = new Set(team.flatMap(member => member ? [member.id] : []));

  function place(pokemon: Pokemon | null, slot: number) {
    if (slot < 0 || slot >= team.length || (pokemon && teamIds.has(pokemon.id))) return false;
    setTeam(team.map((member, i) => i === slot ? pokemon : member));
    if (!pokemon && teamIds.size === 1) setFormation(smart);
    setDirty(true);
    return true;
  }

  function move(next: Team) {
    setTeam(next);
    setFormation(null);
    setDirty(true);
  }

  function applyAvatar(size: number, next?: Trainer) {
    if (size === avatarSize && trainer === next) return;
    setTrainer(next);
    setAvatarSize(size);
    setDirty(true);
  }

  function cycleBackground() {
    setScene(current => (current + 1) % backgrounds.length);
    setDirty(true);
  }

  function selectFormation(next: Formation) {
    setFormation(next);
    setDirty(true);
  }

  function canSwitch() {
    return !dirty || window.confirm("Discard unsaved changes to this team?");
  }

  function newTeam() {
    if (canSwitch()) displayTeam();
  }

  function loadTeam(name: string) {
    const selected = savedTeams.find(saved => saved.name === name);
    if (selected && canSwitch()) displayTeam(selected);
  }

  function displayTeam(selected?: SavedTeam) {
    setBase(selected);
    setLocked(false);
    setShared(false);
    // Keep the first occurrence in older saves that allowed duplicates.
    const seen = new Set<number>();
    const members = selected?.team.map(member => {
      if (!member || seen.has(member.id)) return null;
      seen.add(member.id);
      return member;
    }) ?? Array(6).fill(null);
    setTeam(members);
    const background = selected?.scene ?? 0;
    setScene(Number.isInteger(background) && backgrounds[background] ? background : 0);
    setTrainer(isTrainer(selected?.trainer) ? selected.trainer : undefined);
    const size = selected?.avatarSize;
    setAvatarSize(typeof size === "number" && Number.isInteger(size) && size >= 50 && size <= 150
      ? Math.min(size, 100) : 90);
    const preset = selected?.formation;
    setFormation(!members.some(Boolean) ? smart :
      preset && names.includes(preset.name) && Number.isInteger(preset.variant) ? preset : null);
    setSelectedName(selected?.name ?? "");
    setDirty(false);
    setStorageError("");
  }

  const [saving, setSaving] = useState(false);
  function persist(record: SavedTeam | null, done: (teams: SavedTeam[]) => void) {
    function failed(error: unknown) {
      setLibrary(readLibrary());
      setStorageError(error instanceof Error && !(error instanceof DOMException) ? error.message :
        "Couldn’t update saved teams. Check your browser storage and try again.");
      return false;
    }
    function commit() {
      try {
        const teams = changeLibrary(stale ? undefined : base, record);
        setLibrary({ teams, damaged: false });
        setBase(teams.find(t => t.name === record?.name));
        setStorageError("");
        done(teams);
        return true;
      } catch (error) {
        return failed(error);
      }
    }
    if (!navigator.locks) return commit();
    setSaving(true);
    return navigator.locks.request(storageKey, commit).catch(failed).finally(() => setSaving(false));
  }

  function nameError(name: string) {
    if (!name.trim()) return "Enter a team name.";
    if (savedTeams.some(saved => (stale || saved.name !== base?.name) &&
      saved.name.toLowerCase() === name.trim().toLowerCase())) {
      return "That team name is already taken.";
    }
    return "";
  }

  function renameTeam(value: string) {
    const name = value.trim();
    if (nameError(name)) return false;
    if (base) return persist({ ...base, name }, () => setSelectedName(name));
    setDirty(true);
    setSelectedName(name);
    return true;
  }

  function saveTeam(value = selectedName) {
    const name = value.trim();
    if (nameError(name)) return false;
    const record = {
      name, team, formation: teamIds.size ? formation ?? undefined : undefined,
      avatarSize: avatarSize === 90 ? undefined : avatarSize,
      scene: scene === 0 ? undefined : scene,
      trainer,
    };
    return persist(record, () => {
      setShared(false);
      setSelectedName(name);
      setDirty(false);
    });
  }

  function deleteTeam() {
    if (!isSaved || !window.confirm(`Are you sure you want to delete "${selectedName}"?`)) return;
    const index = savedTeams.findIndex(t => t.name === selectedName);
    return persist(null, remaining => displayTeam(remaining[index] ?? remaining.at(-1)));
  }

  return {
    locked, setLocked,
    scene, cycleBackground,
    team, teamIds, place, move, formation, selectFormation, avatarSize, trainer, applyAvatar, shared, discardDraft,
    saving,
    storageError: library.damaged ? damagedMessage : stale ? conflictMessage : storageError || (draftFailed ? "Could not update your draft. Check your browser storage." : ""),
    menu: { selectedName: stale ? "" : selectedName, savedTeams, dirty: dirty || stale, isSaved, nameError, newTeam, renameTeam, saveTeam, loadTeam, deleteTeam },
  };
}
