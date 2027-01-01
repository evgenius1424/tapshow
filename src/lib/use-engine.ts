import { useSyncExternalStore } from "react";

import type { Engine, Snapshot } from "../core/engine";
import type { Gate, GateSnapshot } from "../core/gate";

export function useSnapshot(engine: Engine): Snapshot {
  return useSyncExternalStore(engine.subscribe, engine.getSnapshot);
}

export function useGate(gate: Gate): GateSnapshot {
  return useSyncExternalStore(gate.subscribe, gate.getSnapshot);
}
