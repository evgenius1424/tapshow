import type {
  JoinRoomConfig,
  JsonValue,
  MessageAction,
  Room,
  TurnServerConfig,
} from "@trystero-p2p/nostr";

import { loadTurnServers } from "./ice";
import type { GateMessage, Message, RawLink } from "./types";

const APP_ID = "evgenius1424/tapshow";
const MAX_RECEIVE_BYTES = 1024 ** 3;
const PING_TIMEOUT_MS = 1_500;
const PAINT_LIMIT_MS = 100;
const REJOIN_COOLDOWN_MS = 6_000;

const NOSTR_RELAYS = readUrls(import.meta.env.VITE_NOSTR_RELAYS, [
  "wss://relay.primal.net",
  "wss://relay.nostr.net",
  "wss://nostr.data.haus",
  "wss://relay.angor.io",
  "wss://nostr.azzamo.net",
]);
const MQTT_BROKERS = readUrls(import.meta.env.VITE_MQTT_BROKERS, [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
]);

type Join = (config: JoinRoomConfig, code: string) => Room | Promise<Room>;

export function createLinks(code: string): RawLink[] {
  return [
    ...(NOSTR_RELAYS.length > 0
      ? [lazyLink(() => import("@trystero-p2p/nostr"), NOSTR_RELAYS, code)]
      : []),
    ...(MQTT_BROKERS.length > 0
      ? [lazyLink(() => import("@trystero-p2p/mqtt"), MQTT_BROKERS, code)]
      : []),
  ];
}

export function createLink(join: Join, urls: string[], code: string): RawLink {
  let handlers: Parameters<RawLink["start"]>[0];
  let room: Room | null = null;
  let messages: MessageAction<JsonValue> | null = null;
  let blobs: MessageAction<Blob> | null = null;
  let joinedAt = 0;
  let busy = false;
  let closed = false;

  const connect = async () => {
    const turnConfig = (await loadTurnServers()) as TurnServerConfig[];
    if (closed) return;
    const joined = await join(
      {
        appId: APP_ID,
        ...(import.meta.env.VITE_TEST_STUN
          ? {
              rtcConfig: {
                iceServers: [{ urls: import.meta.env.VITE_TEST_STUN }],
              },
            }
          : {}),
        identity: "none",
        maxReceiveBytes: MAX_RECEIVE_BYTES,
        relayConfig: { urls, warnOnRelayFailure: false },
        turnConfig,
      },
      code,
    );
    if (closed) {
      void joined.leave().catch(() => undefined);
      return;
    }
    room = joined;
    joinedAt = Date.now();
    const active = room;
    messages = room.makeAction<JsonValue>("msg");
    blobs = room.makeAction<Blob>("blob");
    messages.onMessage(
      (data, { peerId }) =>
        !closed &&
        active === room &&
        handlers.onMessage(peerId, data as unknown as Message | GateMessage),
    );
    blobs.onMessage((data, { peerId, metadata }) => {
      if (closed || active !== room || !metadata) return;
      const { hash, type } = metadata as { hash: string; type: string };
      if (
        typeof hash === "string" &&
        typeof type === "string" &&
        type.length < 256
      )
        handlers.onBlob(peerId, hash, new Blob([data], { type }));
    });
    blobs.onReceiveProgress((_progress, { metadata, peerId }) => {
      if (!closed && active === room && metadata)
        handlers.onProgress((metadata as { hash: string }).hash, peerId);
    });
    room.onError(
      (error) =>
        !closed &&
        active === room &&
        error.code === "peer-connect-failed" &&
        handlers.onBlocked(error.peerId),
    );
    room.onPeerJoin(
      ({ peerId }) => !closed && active === room && handlers.onJoin(peerId),
    );
    room.onPeerLeave(
      ({ peerId }) => !closed && active === room && handlers.onLeave(peerId),
    );
  };

  const rejoin = async () => {
    const previous = room;
    const peerIds = Object.keys(previous?.getPeers() ?? {});
    room = messages = blobs = null;
    await previous?.leave().catch(() => undefined);
    if (closed) return;
    peerIds.forEach((peerId) => handlers.onLeave(peerId));
    await connect();
  };

  const probe = async () => {
    if (busy || closed) return;
    busy = true;
    try {
      if (!room) return await connect();
      const alive = await hasLivePeer(room);
      if (!closed && !alive && Date.now() - joinedAt > REJOIN_COOLDOWN_MS)
        await rejoin();
    } catch {
      room = messages = blobs = null;
    } finally {
      busy = false;
    }
  };

  return {
    start: (next) => {
      handlers = next;
      void probe();
    },
    send: (message, peerId) => {
      messages
        ?.send(message as unknown as JsonValue, { target: peerId })
        .catch(() => undefined);
    },
    sendBlob: async (hash, blob, peerId) => {
      await blobs?.send(blob, {
        target: peerId,
        metadata: { hash, type: blob.type },
      });
    },
    binding: (peerId) => {
      const connection = room?.getPeers()[peerId]?.connection;
      const own = fingerprintOf(connection?.localDescription);
      const peer = fingerprintOf(connection?.remoteDescription);
      return own && peer ? { own, peer } : null;
    },
    probe: () => void probe(),
    close: () => {
      closed = true;
      void room?.leave().catch(() => undefined);
      room = messages = blobs = null;
    },
  };
}

function lazyLink(
  load: () => Promise<{ joinRoom: Join }>,
  urls: string[],
  code: string,
): RawLink {
  let library: ReturnType<typeof load> | undefined;
  const loadOnce = () => {
    library ??= nextPaint().then(load);
    library.catch(() => (library = undefined));
    return library;
  };
  const link = createLink(
    async (config, room) => (await loadOnce()).joinRoom(config, room),
    urls,
    code,
  );
  return {
    ...link,
    start: (handlers) => {
      loadOnce().catch(() => undefined);
      link.start(handlers);
    },
  };
}

function fingerprintOf(
  description: RTCSessionDescription | null | undefined,
): string {
  const lines = description?.sdp.match(/^a=fingerprint:.+$/gm) ?? [];
  return [...new Set(lines.map((line) => line.trim().toLowerCase()))]
    .sort()
    .join();
}

function nextPaint(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, PAINT_LIMIT_MS);
    requestAnimationFrame(() => setTimeout(resolve));
  });
}

async function hasLivePeer(room: Room): Promise<boolean> {
  const pings = Object.keys(room.getPeers()).map((peerId) =>
    Promise.race([room.ping(peerId), rejectAfter(PING_TIMEOUT_MS)]),
  );
  return Promise.any(pings).then(
    () => true,
    () => false,
  );
}

function rejectAfter(ms: number): Promise<never> {
  return new Promise((_resolve, reject) =>
    setTimeout(() => reject(new Error("timeout")), ms),
  );
}

function readUrls(value: string | undefined, fallback: string[]): string[] {
  if (value === undefined) return fallback;
  return value.split(",").filter(Boolean);
}
