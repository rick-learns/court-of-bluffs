// Octagonal velvet table with four seat pods around the center stage.
import type { ReactNode } from "react";
import type { TableScene } from "../lib/scene";
import { CenterStage } from "./CenterStage";
import { SeatPod, type PodPosition } from "./SeatPod";

const POSITIONS: PodPosition[] = ["bottom", "left", "top", "right"];

interface TableProps {
  scene: TableScene;
  sceneKey: string;
  humanSeat?: number;
  children?: ReactNode;
}

export function Table({ scene, sceneKey, humanSeat, children }: TableProps) {
  const actor = scene.turn?.actorSeat ?? scene.pending?.actorSeat ?? null;
  const target = scene.turn?.action.targetSeat ?? scene.pending?.action.targetSeat ?? null;
  return (
    <div className="table-stage">
      <div className="table-felt" aria-hidden="true">
        <div className="table-felt__rim" />
        <div className="table-felt__inlay" />
      </div>
      {scene.seats.map((seat) => (
        <div key={seat.seatId} className={`table-stage__slot table-stage__slot--${POSITIONS[seat.seatId % 4]}`}>
          <SeatPod
            seat={seat}
            prev={scene.prevSeats?.[seat.seatId] ?? null}
            position={POSITIONS[seat.seatId % 4]}
            viewer={scene.viewer}
            line={scene.lines.get(seat.seatId)}
            seals={scene.seals.get(seat.seatId) ?? []}
            isActor={actor === seat.seatId}
            isTarget={target === seat.seatId}
            isWinner={scene.winnerSeat === seat.seatId}
            isHuman={humanSeat === seat.seatId}
            sceneKey={sceneKey}
          />
        </div>
      ))}
      <div className="table-stage__center">
        <CenterStage scene={scene} sceneKey={sceneKey} />
      </div>
      {children}
    </div>
  );
}
