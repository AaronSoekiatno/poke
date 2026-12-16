import { useState } from "react";
import { loadTeams, storeTeams } from "../services/teamStorage";
import type { Pokemon, Position, SavedTeam, Team } from "../types";

export function useTeam() {
  const [team, setTeam] = useState<Team>(Array(6).fill(null));
  const [savedTeams, setSavedTeams] = useState<SavedTeam[]>(loadTeams);
  const [selectedName, setSelectedName] = useState("");
  const [dirty, setDirty] = useState(false);
  const isSaved = savedTeams.some(saved => saved.name === selectedName);
  const [storageError, setStorageError] = useState("");
  const teamIds = new Set(team.flatMap(member => member ? [member.id] : []));

  function place(pokemon: Pokemon | null, slot: number) {
    if (slot < 0 || slot >= team.length || (pokemon && teamIds.has(pokemon.id))) return false;
    setTeam(team.map((member, i) => i === slot ? pokemon : member));
    setDirty(true);
    return true;
  }

  function move(slot: number, position: Position) {
    setTeam(current => current.map((member, i) =>
      i === slot && member ? { ...member, position } : member
    ));
    setDirty(true);
  }

  function canSwitch() {
    return !dirty || window.confirm("Discard unsaved changes to this team?");
  }

  function newTeam() {
    if (!canSwitch()) return;
    setTeam(Array(6).fill(null));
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
    const next = isSaved
      ? savedTeams.map(saved => saved.name === selectedName ? { name, team } : saved)
      : [...savedTeams, { name, team }];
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
    team, teamIds, place, move, storageError,
    menu: { selectedName, savedTeams, dirty, isSaved, nameError, newTeam, renameTeam, saveTeam, loadTeam, deleteTeam },
  };
}
