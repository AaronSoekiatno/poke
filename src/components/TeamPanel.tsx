import { Publish } from "./Publish";
import { useRef, useState } from "react";
import type { DexEntry, Team } from "../types";
import { TeamMenu, type MenuControls, type TeamMenuProps } from "./TeamMenu";
import { portraitFile } from "../services/exportPortrait";
import { backgrounds } from "../services/teamLink";
import { SharePortrait } from "./SharePortrait";
import type { Formation } from "../services/formations";
import { FormationCarousel } from "./FormationCarousel";
import { AvatarEditor } from "./AvatarEditor";
import { TeamPortrait } from "./TeamPortrait";
import type { Trainer } from "../services/trainer";

interface Props extends MenuControls {
  signedIn: boolean;
  onPublished: () => void;
  initialScene?: number;
  initialShadows?: boolean;
  team: Team;
  catalog: DexEntry[] | null;
  onMove: (team: Team) => void;
  formation: Formation | null;
  avatarSize: number;
  trainer?: Trainer;
  onAvatar: (size: number, trainer?: Trainer) => void;
  onFormation: (next: Formation) => void;
  menu: TeamMenuProps;
  onStart: () => void;
}

export function TeamPanel({ signedIn, onPublished, initialScene, initialShadows, menuState, setMenuState, team, catalog, onMove, menu, onStart, formation, onFormation, avatarSize, trainer, onAvatar }: Props) {
  const avatarWidth = 0.14 * avatarSize / 100;
  const [shadows, setShadows] = useState(initialShadows ?? true);
  const [scene, setScene] = useState(initialScene ?? 0);
  const background = backgrounds[scene];
  const portrait = useRef<HTMLDivElement>(null);
  const hasMembers = team.some(Boolean);

  const snapshot = { name: menu.selectedName, team, formation, avatarSize, scene, shadows, trainer };

  function renderFile() {
    return portraitFile(portrait.current!, background.file, shadows, menu.selectedName, avatarWidth, trainer);
  }

  return (
    <div className="roster">
      <div className="team-heading">
        <TeamMenu {...menu} menuState={menuState} setMenuState={setMenuState} />
        <div className="team-status">
          <div className="progress">
            {team.map((member, i) => <i key={i} aria-hidden="true" className={member ? "ball filled" : "ball"} />)}
            <span>{team.filter(Boolean).length} / {team.length}</span>
          </div>
        </div>
      </div>
      <TeamPortrait portrait={portrait} team={team} catalog={catalog} formation={formation} trainer={trainer}
        avatarWidth={avatarWidth} scene={scene} shadows={shadows} onMove={onMove} onStart={onStart} />
      <div className="portrait-tools">
        {hasMembers && <FormationCarousel formation={formation} onSelect={onFormation} />}
        <div className="portrait-controls">
          <button className="change-background" aria-label="Change background" title="Change background"
            onClick={() => setScene(current => (current + 1) % backgrounds.length)}>
            <img alt="" src={import.meta.env.BASE_URL + background.file} />
            <span aria-live="polite">{background.name}</span>
            <span aria-hidden="true">&#x21bb;</span>
          </button>
          <button className="shadow-toggle" role="switch" aria-checked={shadows}
            onClick={() => setShadows(value => !value)}>
            Shadows
          </button>
          <AvatarEditor size={avatarSize} trainer={trainer} onApply={onAvatar} />
        </div>
      </div>
      {hasMembers && (
        <div className="portrait-actions">
          <button type="button" className="save-action" disabled={(menu.isSaved && !menu.dirty) || menuState === "save" || menuState === "rename"}
            onClick={() => menu.selectedName ? menu.saveTeam() : setMenuState("save")}>
            {menu.isSaved && !menu.dirty ? "Saved" : "Save team"}
          </button>
          <SharePortrait snapshot={snapshot} renderFile={renderFile} />
          <Publish snapshot={snapshot} signedIn={signedIn} onPublished={onPublished} />
        </div>
      )}
    </div>
  );
}
