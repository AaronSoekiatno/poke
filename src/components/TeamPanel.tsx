import { lazy, Suspense, useRef } from "react";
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

const Publish = lazy(() => import("./Publish").then(module => ({ default: module.Publish })));

interface Props extends MenuControls {
  locked: boolean;
  signedIn: boolean;
  onPublished: () => void;
  scene: number;
  onChangeBackground: () => void;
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

export function TeamPanel({ locked, signedIn, onPublished, scene, onChangeBackground, menuState, setMenuState, team, catalog, onMove, menu, onStart, formation, onFormation, avatarSize, trainer, onAvatar }: Props) {
  const avatarWidth = 0.14 * avatarSize / 100;
  const background = backgrounds[scene];
  const portrait = useRef<HTMLDivElement>(null);
  const hasMembers = team.some(Boolean);
  const saved = menu.isSaved && !menu.dirty;

  const snapshot = { name: menu.selectedName, team, formation, avatarSize, scene, trainer };

  function renderFile() {
    return portraitFile(portrait.current!, background.file, menu.selectedName, avatarWidth, trainer);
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
        avatarWidth={avatarWidth} scene={scene} locked={locked} onMove={onMove} onStart={onStart} />
      <div className="portrait-tools">
        {hasMembers && <FormationCarousel formation={formation} onSelect={onFormation} disabled={locked} />}
        <fieldset className="portrait-controls" disabled={locked}>
          <button className="change-background" aria-label="Change background" title="Change background"
            onClick={onChangeBackground}>
            <img alt="" src={import.meta.env.BASE_URL + background.file} />
            <span aria-live="polite">{background.name}</span>
            <span aria-hidden="true">&#x21bb;</span>
          </button>
          <AvatarEditor size={avatarSize} trainer={trainer} onApply={onAvatar} />
        </fieldset>
      </div>
      {hasMembers && (
        <div className="portrait-actions">
          <button type="button" className="save-action" disabled={saved || menuState === "save" || menuState === "rename"}
            onClick={() => menu.selectedName ? menu.saveTeam() : setMenuState("save")}>
            {saved ? "Saved" : "Save team"}
          </button>
          <SharePortrait snapshot={snapshot} renderFile={renderFile} />
          <Suspense fallback={null}>
            <Publish resume={menu.resumePublish} key={menu.selectedName} signedIn={signedIn} snapshot={snapshot} onPublished={onPublished} />
          </Suspense>
        </div>
      )}
    </div>
  );
}
