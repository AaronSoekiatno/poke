import { memo } from "react";
import { trainerLayers, type Trainer } from "../services/trainer";

export const TrainerSprite = memo(function TrainerSprite({ trainer }: { trainer?: Trainer }) {
  if (!trainer) return <div className="trainer-sprite trainer-shadow" role="img" aria-label="Shadow trainer" />;
  return (
    <svg className="trainer-sprite" viewBox="0 0 56 96" role="img" aria-label="Custom trainer" shapeRendering="crispEdges">
      {trainerLayers(trainer).map(({ fill, d }, index) => <path key={index} fill={fill} d={d} />)}
    </svg>
  );
});
