import { codeOf, createKey } from "./ids";
import { read, write } from "./storage";

export const ROOM_TTL_MS = 12 * 60 * 60 * 1000;

export type RoomRecord = {
  key: string | null;
  usedAt: number;
  isUnclaimed: boolean;
  isEnded: boolean;
  received: string[];
};

const PREFIX = "tapshow:room2:";

export function createRoom(): string {
  const key = createKey();
  const code = codeOf(key);
  save(code, { ...emptyRecord(), key, isUnclaimed: true });
  return code;
}

export function enterRoom(code: string): RoomRecord {
  const known = readRoom(code);
  if (known && !isOver(known)) return known;
  const room = { ...emptyRecord(), isEnded: known?.isEnded ?? false };
  save(code, room);
  return room;
}

export function readRoom(code: string): RoomRecord | null {
  try {
    return JSON.parse(read(PREFIX + code) ?? "null") as RoomRecord | null;
  } catch {
    return null;
  }
}

export function updateRoom(code: string, patch: Partial<RoomRecord>): void {
  save(code, { ...(readRoom(code) ?? emptyRecord()), ...patch });
}

export function claimRoom(code: string): boolean {
  if (!readRoom(code)?.isUnclaimed) return false;
  updateRoom(code, { isUnclaimed: false });
  return true;
}

export function isOver(room: RoomRecord | null): boolean {
  return (
    room !== null && (room.isEnded || Date.now() - room.usedAt > ROOM_TTL_MS)
  );
}

function emptyRecord(): RoomRecord {
  return {
    key: null,
    usedAt: Date.now(),
    isUnclaimed: false,
    isEnded: false,
    received: [],
  };
}

function save(code: string, room: RoomRecord): void {
  write(PREFIX + code, JSON.stringify(room));
}
