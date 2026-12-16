import type { Team } from "../types";

export function TeamPanel({ team }: { team: Team }) {
  return (
    <div className="roster">
      <div className="team-heading">
        <h1>My Team</h1>
        <div className="progress" aria-hidden="true">
          {team.map((member, i) => <i key={i} className={member ? "ball filled" : "ball"} />)}
        </div>
        <span>{team.filter(Boolean).length} / {team.length}</span>
      </div>
      <div className="portrait" role="group" aria-label="Team portrait">
        {team.map((pokemon, idx) => (
          <div key={idx} className="member">
            {pokemon && <>
              <img src={pokemon.imageUrl} alt="" />
              <span>{pokemon.name}</span>
            </>}
          </div>
        ))}
      </div>
    </div>
  );
}
