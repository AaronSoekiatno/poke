import { useCallback, useEffect, useRef, useState } from "react";
import { clearDraft, loadDraft, loadTeams, storeDraft, storeTeams } from "../services/teamStorage";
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
  const [savedTeams, setSavedTeams] = useState<SavedTeam[]>(loadTeams);
  const [selectedName, setSelectedName] = useState(() => {
    const name = initial?.name.trim() ?? "";
    if (draft && !link && savedTeams.some(t => t.name === name)) return name;
    return savedTeams.some(t => t.name.toLowerCase() === name.toLowerCase()) ? "" : name;
  });
  const [shared, setShared] = useState(!!link);
  const [dirty, setDirty] = useState(!!draft);
  const [locked, setLocked] = useState(false);
  const isSaved = savedTeams.some(saved => saved.name === selectedName);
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
      const raw = storeDraft(origin, { name: selectedName, team, formation, avatarSize, trainer, scene });
      lastDraft.current = { source: origin, raw };
      setDraftFailed(false);
    } catch {
      setDraftFailed(true);
    }
  }, [dirty, shared, source, selectedName, team, formation, avatarSize, trainer, scene, discardDraft]);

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

  function persist(teams: SavedTeam[]) {
    try {
      storeTeams(teams);
      setSavedTeams(teams);
      setStorageError("");
      return true;
    } catch {
      setStorageError("Couldn’t update saved teams. Check your browser storage and try again.");
      return false;
    }
  }

  function nameError(name: string) {
    if (!name.trim()) return "Enter a team name.";
    if (savedTeams.some(saved => saved.name !== selectedName &&
      saved.name.toLowerCase() === name.trim().toLowerCase())) {
      return "That team name is already taken.";
    }
    return "";
  }

  function renameTeam(value: string) {
    const name = value.trim();
    if (nameError(name)) return false;
    if (isSaved) {
      const renamed = savedTeams.map(saved => saved.name === selectedName ? { ...saved, name } : saved);
      if (!persist(renamed)) return false;
    } else setDirty(true);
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
    const next = isSaved
      ? savedTeams.map(saved => saved.name === selectedName ? record : saved)
      : [...savedTeams, record];
    if (!persist(next)) return false;
    setShared(false);
    setSelectedName(name);
    setDirty(false);
    return true;
  }

  function deleteTeam() {
    if (!isSaved || !window.confirm(`Are you sure you want to delete "${selectedName}"?`)) return;
    const index = savedTeams.findIndex(t => t.name === selectedName);
    const remaining = savedTeams.filter(t => t.name !== selectedName);
    if (persist(remaining)) displayTeam(remaining[index] ?? remaining.at(-1));
  }

  return {
    locked, setLocked,
    scene, cycleBackground,
    team, teamIds, place, move, formation, selectFormation, avatarSize, trainer, applyAvatar, shared, discardDraft,
    storageError: storageError || (draftFailed ? "Could not update your draft. Check your browser storage." : ""),
    menu: { selectedName, savedTeams, dirty, isSaved, nameError, newTeam, renameTeam, saveTeam, loadTeam, deleteTeam },
  };
}
