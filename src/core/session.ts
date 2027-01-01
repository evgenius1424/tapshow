import { Engine } from "./engine";
import { Gate } from "./gate";
import { createId, isCode } from "./ids";
import { createLinks } from "./links";
import {
  claimRoom,
  createRoom,
  enterRoom,
  isOver,
  readRoom,
  updateRoom,
} from "./rooms";
import { read, write } from "./storage";
import { createBrowserStore, deleteUnusedFiles } from "./store";
import type { Role } from "./types";

export type Session = {
  engine: Engine;
  gate: Gate;
  end: (clear: boolean) => Promise<void>;
};

const SCREEN_CACHE_BYTES = 512 * 1024 * 1024;
const END_WAIT_MS = 2_000;
const RELAY_END_WAIT_MS = 300;
const CLEAR_WAIT_MS = 1_000;
const DEVICE_KEY = "tapshow:device";
const DISPLAY_ROOM_KEY = "tapshow:display-room";
const REMOTE_ROOM_KEY = "tapshow:remote-room";
const LOCAL_ROOM = "LOCAL";

const OLD_PREFIX = "spielenium:";

keepOldSettings();

export function openSession(role: Role, code: string): Session {
  const room = enterRoom(code);
  if (role === "remote") write(REMOTE_ROOM_KEY, code);

  let isLeaving = false;
  const leave = async (clear: boolean) => {
    if (clear) await engine.forgetBorrowedDecks().catch(() => undefined);
    engine.stop();
    gate.stop();
    if (clear) await deleteUnusedFiles(CLEAR_WAIT_MS).catch(() => undefined);
    location.replace(role === "display" ? "/screen" : "/remote?ended");
  };
  const finish = async (
    clear: { here: boolean; elsewhere: boolean },
    waitMs: number,
  ) => {
    if (isLeaving) return;
    isLeaving = true;
    updateRoom(code, { isEnded: true });
    await gate.announceEnd(clear.elsewhere, waitMs);
    await leave(clear.here);
  };

  const gate = new Gate({
    code,
    role,
    key: room.key,
    claim: () => claimRoom(code),
    isOver: () => isOver(readRoom(code)),
    onKey: (key) => updateRoom(code, { key, usedAt: Date.now() }),
    onEnd: (clear) =>
      void finish({ here: clear, elsewhere: clear }, RELAY_END_WAIT_MS),
    onExpire: () => {
      if (isLeaving) return;
      isLeaving = true;
      void leave(false);
    },
  });
  const engine = new Engine({
    code,
    role,
    deviceId: deviceId(role),
    store: createBrowserStore(
      role === "display" ? SCREEN_CACHE_BYTES : undefined,
    ),
    links: createLinks(code).map((link) => gate.guard(link)),
    received: room.received,
    onReceive: (received) => updateRoom(code, { received }),
    onUse: () => updateRoom(code, { usedAt: Date.now() }),
  });
  void engine.start();

  const probe = () => {
    if (document.visibilityState === "visible") engine.probe();
  };
  document.addEventListener("visibilitychange", probe);
  window.addEventListener("pageshow", (event) => event.persisted && probe());
  window.addEventListener("online", probe);
  window.addEventListener("focus", probe);
  document.addEventListener("resume", probe);

  return {
    engine,
    gate,
    end: (clear) =>
      finish(
        {
          here: clear && role === "display",
          elsewhere: clear && role === "remote",
        },
        END_WAIT_MS,
      ),
  };
}

export function openLocalDecks(): Engine {
  const engine = new Engine({
    code: LOCAL_ROOM,
    role: "remote",
    deviceId: deviceId("remote"),
    store: createBrowserStore(),
    links: [],
  });
  void engine.start();
  return engine;
}

export function displayRoom(): string {
  const saved = read(DISPLAY_ROOM_KEY);
  if (saved && isLive(saved)) return saved;
  const code = createRoom();
  write(DISPLAY_ROOM_KEY, code);
  return code;
}

export function becomeScreen(code: string): void {
  enterRoom(code);
  write(DISPLAY_ROOM_KEY, code);
  location.assign("/screen");
}

export function lastRemoteRoom(): string | null {
  const saved = read(REMOTE_ROOM_KEY);
  return saved && isLive(saved) ? saved : null;
}

export function hasEnded(code: string): boolean {
  return readRoom(code)?.isEnded ?? false;
}

export function remoteUrl(code: string): string {
  return `${location.origin}/r#${code}`;
}

export function codeFromLink(link: string): string | null {
  const code = link.trim().split("#").pop() ?? "";
  return isCode(code) ? code : null;
}

function isLive(code: string): boolean {
  const room = readRoom(code);
  return isCode(code) && room !== null && !isOver(room);
}

function deviceId(role: Role): string {
  return `${readOrCreate(DEVICE_KEY, createId)}:${role}`;
}

function keepOldSettings(): void {
  for (const name of ["device", "sort", "type-pad"]) {
    const old = read(OLD_PREFIX + name);
    if (old && !read(`tapshow:${name}`)) write(`tapshow:${name}`, old);
  }
}

function readOrCreate(key: string, create: () => string): string {
  const existing = read(key);
  if (existing) return existing;
  const value = create();
  write(key, value);
  return value;
}
