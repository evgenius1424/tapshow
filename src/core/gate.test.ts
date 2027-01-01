import { afterEach, expect, it, vi } from "vitest";

import { Hub, memoryStore, settle } from "../test/fakes";
import { Engine } from "./engine";
import { BLOCKED_MS, Gate, GATE_TICK_MS, PROTOCOL } from "./gate";
import { codeOf, createKey } from "./ids";
import type { GateMessage, Item, Message, RawLink, Role } from "./types";

const key = createKey();
const code = codeOf(key);
const open: { engine: Engine; gate: Gate }[] = [];

afterEach(() => {
  open.splice(0).forEach(({ engine, gate }) => {
    engine.stop();
    gate.stop();
  });
  vi.useRealTimers();
});

it("lets the first remote in and asks about the next one", async () => {
  const hub = new Hub();
  const screen = await join(hub, "screen", "display", { key, isNew: true });
  const phone = await join(hub, "phone", "remote");
  expect(phone.gate.getSnapshot().isIn).toBe(true);
  await phone.engine.addItems(words("Tiger"), new Map());
  await settle();
  expect(labels(screen.engine)).toEqual(["Tiger"]);

  const guest = await join(hub, "guest", "remote");
  expect(guest.gate.getSnapshot()).toMatchObject({
    isIn: false,
    isAsking: true,
  });
  expect(guest.engine.getSnapshot().decks).toEqual([]);
  expect(phone.engine.getSnapshot().devices).toHaveLength(1);
  const [request] = phone.gate.getSnapshot().requests;
  expect(request?.number).toBe(guest.gate.getSnapshot().number);

  phone.gate.admit(request!.device);
  await settle();
  expect(labels(guest.engine)).toEqual(["Tiger"]);
  expect(screen.gate.getSnapshot().requests).toEqual([]);
  expect(phone.gate.getSnapshot().requests).toEqual([]);
});

it("keeps a refused device out", async () => {
  const hub = new Hub();
  const phone = await join(hub, "phone", "remote", { key });
  await phone.engine.addItems(words("Tiger"), new Map());
  const guest = await join(hub, "guest", "remote");
  phone.gate.deny("guest");
  await settle();
  expect(guest.gate.getSnapshot()).toMatchObject({
    isIn: false,
    isDenied: true,
  });
  expect(guest.engine.getSnapshot().decks).toEqual([]);
  expect(phone.gate.getSnapshot().requests).toEqual([]);
});

it("never sends content to, or takes commands from, an unknown device", async () => {
  const hub = new Hub();
  const phone = await join(hub, "phone", "remote", { key });
  await phone.engine.addItems(words("Tiger"), new Map());
  const seen: (Message | GateMessage)[] = [];
  const stranger = hub.rawLink("stranger");
  stranger.start({
    onJoin: () => undefined,
    onLeave: () => undefined,
    onBlob: () => undefined,
    onProgress: () => undefined,
    onBlocked: () => undefined,
    onMessage: (_id, message) => {
      seen.push(message);
      if (message.t === "proof") stranger.send(message, "phone");
    },
  });
  const state = {
    ...phone.engine.getSnapshot().room,
    clock: { n: 99, by: "stranger" },
    blank: true,
  };
  stranger.send({ t: "state", state }, "phone");
  stranger.send({ t: "pull", room: true, deck: true }, "phone");
  stranger.send({ t: "end", clear: true }, "phone");
  await settle();
  phone.engine.show("Tiger");
  await settle();

  expect(phone.engine.getSnapshot().room.blank).toBe(false);
  expect(phone.ended).not.toHaveBeenCalled();
  expect(new Set(seen.map(({ t }) => t))).toEqual(new Set(["proof"]));
  expect(JSON.stringify(seen)).not.toContain(key);
});

it("asks only devices that hold the room's key", async () => {
  const hub = new Hub();
  const heard: GateMessage["t"][] = [];
  const stranger = hub.rawLink("stranger");
  stranger.start({
    onJoin: () => undefined,
    onLeave: () => undefined,
    onBlob: () => undefined,
    onProgress: () => undefined,
    onBlocked: () => undefined,
    onMessage: (from, message) => {
      heard.push((message as GateMessage).t);
      if (from === "phone") stranger.send(message, "guest");
    },
  });
  const phone = await join(hub, "phone", "remote", { key });
  const guest = await join(hub, "guest", "remote");
  stranger.send({ t: "deny" }, "guest");
  await settle();

  expect(heard).not.toContain("knock");
  expect(guest.gate.getSnapshot()).toMatchObject({
    isAsking: true,
    isDenied: false,
  });
  phone.gate.admit("guest");
  await settle();
  expect(guest.gate.getSnapshot().isIn).toBe(true);
});

it("ignores a key that doesn't belong to the link", async () => {
  const hub = new Hub();
  const guest = await join(hub, "guest", "remote");
  const liar = hub.rawLink("liar");
  liar.start({
    onJoin: () => undefined,
    onLeave: () => undefined,
    onBlob: () => undefined,
    onProgress: () => undefined,
    onBlocked: () => undefined,
    onMessage: () => undefined,
  });
  liar.send({ t: "admit", key: createKey() }, "guest");
  await settle();
  expect(guest.gate.getSnapshot().isIn).toBe(false);
});

it("recovers when the first answers are lost", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  const hub = new Hub();
  await join(hub, "screen", "display", { key, isNew: true, drops: 2 });
  const phone = await join(hub, "phone", "remote");
  expect(phone.engine.getSnapshot().devices).toEqual([]);
  for (let turn = 0; turn < 3; turn += 1) {
    vi.advanceTimersByTime(GATE_TICK_MS);
    await settle();
  }
  expect(phone.engine.getSnapshot().devices).toHaveLength(1);
});

it.each([
  [PROTOCOL - 1, "peer-outdated"],
  [PROTOCOL + 1, "self-outdated"],
])("says which page to reload when versions differ", async (v, problem) => {
  const hub = new Hub();
  const phone = await join(hub, "phone", "remote", { key });
  const other = hub.rawLink("screen");
  other.start({
    onJoin: () => undefined,
    onLeave: () => undefined,
    onBlob: () => undefined,
    onProgress: () => undefined,
    onBlocked: () => undefined,
    onMessage: () => undefined,
  });
  other.send({ t: "knock", device: "screen", role: "display", v }, "phone");
  await settle();
  expect(phone.gate.getSnapshot()).toMatchObject({ problem, requests: [] });
  other.close();
  expect(phone.gate.getSnapshot().problem).toBeNull();
});

it("reports a blocked network until a device joins or time passes", async () => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  const hub = new Hub();
  let block = (_id: string) => {};
  const phone = await join(hub, "phone", "remote", {
    key,
    onStart: (handlers) => (block = handlers.onBlocked),
  });
  const { gate } = phone;
  block("screen");
  expect(gate.getSnapshot().problem).toBe("blocked");
  vi.advanceTimersByTime(BLOCKED_MS + GATE_TICK_MS);
  expect(gate.getSnapshot().problem).toBeNull();
  block("screen");
  await join(hub, "screen", "display", { key });
  expect(gate.getSnapshot().problem).toBeNull();
});

it("ends the room everywhere", async () => {
  const hub = new Hub();
  const screen = await join(hub, "screen", "display", { key });
  const phone = await join(hub, "phone", "remote", { key });
  await phone.gate.announceEnd(true, 0);
  await settle();
  expect(screen.ended).toHaveBeenCalledWith(true);
  await phone.engine.addItems(words("Late"), new Map());
  await settle();
  expect(screen.engine.getSnapshot().decks).toEqual([]);
});

it("doesn't answer once the room is over", async () => {
  const hub = new Hub();
  const phone = await join(hub, "phone", "remote", { key, isOver: true });
  const friend = await join(hub, "friend", "remote", { key });
  expect(phone.expired).toHaveBeenCalledOnce();
  expect(friend.engine.getSnapshot().devices).toEqual([]);
});

async function join(
  hub: Hub,
  id: string,
  role: Role,
  options: {
    key?: string;
    isNew?: boolean;
    isOver?: boolean;
    drops?: number;
    onStart?: (handlers: Parameters<RawLink["start"]>[0]) => void;
  } = {},
) {
  let canClaim = options.isNew ?? false;
  let drops = options.drops ?? 0;
  const ended = vi.fn();
  const expired = vi.fn();
  const gate = new Gate({
    code,
    role,
    device: id,
    key: options.key ?? null,
    claim: () => {
      const isFirst = canClaim;
      canClaim = false;
      return isFirst;
    },
    isOver: () => options.isOver ?? false,
    onKey: () => undefined,
    onEnd: ended,
    onExpire: expired,
  });
  const raw = hub.rawLink(id);
  const engine = new Engine({
    code,
    role,
    deviceId: id,
    store: memoryStore(),
    links: [
      gate.guard({
        ...raw,
        start: (handlers) => {
          options.onStart?.(handlers);
          raw.start(handlers);
        },
        send: (message, peerId) => {
          if (drops > 0) drops -= 1;
          else raw.send(message, peerId);
        },
      }),
    ],
  });
  open.push({ engine, gate });
  await engine.start();
  await settle();
  return { engine, gate, ended, expired };
}

function words(...names: string[]): Item[] {
  return names.map((id) => ({ kind: "text", id, label: id }));
}

function labels(engine: Engine): string[] {
  return engine.getSnapshot().deck?.items.map(({ label }) => label) ?? [];
}
