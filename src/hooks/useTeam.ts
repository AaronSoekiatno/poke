import { useState } from "react";
import { loadTeams, storeTeams } from "../services/teamStorage";
import type { Pokemon, SavedTeam, Team } from "../types";

export function useTeam() {
  const [team, setTeam] = useState<Team>(Array(6).fill(null));
  const [savedTeams, setSavedTeams] = useState<SavedTeam[]>(loadTeams);
  const [selectedName, setSelectedName] = useState("");
  const [storageError, setStorageError] = useState("");
  const emptySlot = team.indexOf(null);
  const teamIds = new Set(team.flatMap(member => member ? [member.id] : []));

  function place(pokemon: Pokemon, slot: number) {
    if (slot < 0 || slot >= team.length || teamIds.has(pokemon.id)) return false;
    setTeam(team.map((member, i) => i === slot ? pokemon : member));
    setSelectedName("");
    return true;
  }

  function loadTeam(name: string) {
    const selected = savedTeams.find(saved => saved.name === name);
    if (!selected) return;
    // Keep the first occurrence in older saves that allowed duplicates.
    const seen = new Set<number>();
    const members = selected.team.map(member => {
      if (!member || seen.has(member.id)) return null;
      seen.add(member.id);
      return member;
    });
    setTeam(members);
    setSelectedName(name);
    return members.find(member => member !== null);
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

  function saveTeam(teamName: string) {
    const name = teamName.trim();
    if (!name) {
      window.alert("Please enter a team name");
      return false;
    }
    if (savedTeams.some(saved => saved.name.toLowerCase() === name.toLowerCase())) {
      window.alert("A team with this name already exists");
      return false;
    }
    if (!persist([...savedTeams, { name, team }])) return false;
    setSelectedName(name);
    return true;
  }

  function deleteTeam(name: string) {
    if (window.confirm(`Are you sure you want to delete "${name}"?`)) {
      if (persist(savedTeams.filter(t => t.name !== name))) setSelectedName("");
    }
  }

  return { team, teamIds, emptySlot, place, loadTeam, savedTeams, selectedName, storageError, saveTeam, deleteTeam };
}
