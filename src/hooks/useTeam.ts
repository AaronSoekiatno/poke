import { useState } from "react";
import { loadTeams, storeTeams } from "../services/teamStorage";
import type { Pokemon, SavedTeam, Team } from "../types";
import { names, smart, type Formation } from "../services/formations";

export function useTeam() {
  const [team, setTeam] = useState<Team>(Array(6).fill(null));
  const [formation, setFormation] = useState<Formation | null>(smart);
  const [avatarSize, setAvatarSize] = useState(90);
  const [savedTeams, setSavedTeams] = useState<SavedTeam[]>(loadTeams);
  const [selectedName, setSelectedName] = useState("");
  const [dirty, setDirty] = useState(false);
  const isSaved = savedTeams.some(saved => saved.name === selectedName);
  const [storageError, setStorageError] = useState("");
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

  function resizeAvatar(size: number) {
    if (size === avatarSize) return;
    setAvatarSize(size);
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
    if (!canSwitch()) return;
    setTeam(Array(6).fill(null));
    setAvatarSize(90);
    setFormation(smart);
    setSelectedName("");
    setDirty(false);
    setStorageError("");
  }

  function loadTeam(name: string) {
    const selected = savedTeams.find(saved => saved.name === name);
    if (!selected || !canSwitch()) return;
    // Keep the first occurrence in older saves that allowed duplicates.
    const seen = new Set<number>();
    const members = selected.team.map(member => {
      if (!member || seen.has(member.id)) return null;
      seen.add(member.id);
      return member;
    });
    setTeam(members);
    const size = selected.avatarSize;
    setAvatarSize(typeof size === "number" && Number.isInteger(size) && size >= 50 && size <= 150
      ? Math.min(size, 100) : 90);
    const preset = selected.formation;
    setFormation(!members.some(Boolean) ? smart :
      preset && names.includes(preset.name) && Number.isInteger(preset.variant) ? preset : null);
    setSelectedName(name);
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
    };
    const next = isSaved
      ? savedTeams.map(saved => saved.name === selectedName ? record : saved)
      : [...savedTeams, record];
    if (!persist(next)) return false;
    setSelectedName(name);
    setDirty(false);
    return true;
  }

  function deleteTeam() {
    if (!isSaved || !window.confirm(`Are you sure you want to delete "${selectedName}"?`)) return;
    if (!persist(savedTeams.filter(t => t.name !== selectedName))) return;
    setSelectedName("");
    setDirty(team.some(Boolean));
  }

  return {
    team, teamIds, place, move, formation, selectFormation, avatarSize, resizeAvatar, storageError,
    menu: { selectedName, savedTeams, dirty, isSaved, nameError, newTeam, renameTeam, saveTeam, loadTeam, deleteTeam },
  };
}
