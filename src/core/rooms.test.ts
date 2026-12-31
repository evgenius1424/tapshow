import { afterEach, expect, it, vi } from "vitest";

import { codeOf } from "./ids";
import {
  claimRoom,
  createRoom,
  enterRoom,
  isOver,
  readRoom,
  ROOM_TTL_MS,
  updateRoom,
} from "./rooms";

afterEach(() => vi.useRealTimers());

it("lets one remote claim a new room", () => {
  const code = createRoom();
  expect(codeOf(readRoom(code)!.key!)).toBe(code);
  expect(claimRoom(code)).toBe(true);
  expect(claimRoom(code)).toBe(false);
});

it("ends 12 hours after the last use and forgets the key", () => {
  vi.useFakeTimers();
  const code = createRoom();
  vi.advanceTimersByTime(ROOM_TTL_MS - 1);
  updateRoom(code, { usedAt: Date.now() });
  vi.advanceTimersByTime(ROOM_TTL_MS);
  expect(isOver(readRoom(code))).toBe(false);
  vi.advanceTimersByTime(1);
  expect(isOver(readRoom(code))).toBe(true);
  expect(enterRoom(code).key).toBeNull();
  expect(claimRoom(code)).toBe(false);
});

it("stays ended", () => {
  const code = createRoom();
  updateRoom(code, { isEnded: true });
  expect(isOver(enterRoom(code))).toBe(true);
});
