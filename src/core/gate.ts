import { digest } from "./digest";
import { codeOf, codeOfIdentity, identityOf, isSigned, sign } from "./ids";
import type { GateMessage, Link, Message, RawLink, Role } from "./types";

export const GATE_TICK_MS = 2_000;
export const BLOCKED_MS = 120_000;
export const PROTOCOL = 2;

const LEAVE_POLL_MS = 50;

export type JoinRequest = { device: string; number: number; role: Role };

export type Problem = "blocked" | "peer-outdated" | "self-outdated";

export type GateSnapshot = {
  isIn: boolean;
  isAsking: boolean;
  isDenied: boolean;
  number: number;
  requests: JoinRequest[];
  problem: Problem | null;
};

export type GateOptions = {
  code: string;
  key: string | null;
  role: Role;
  device?: string;
  claim: () => boolean;
  isOver: () => boolean;
  onKey: (key: string) => void;
  onEnd: (clear: boolean) => void;
  onExpire: () => void;
};

type Proof = { identity: string; signature: string };

type Peer = {
  link: RawLink;
  id: string;
  isMember: boolean;
  isTrusted: boolean;
  version: number;
  proof: Proof | null;
  request: JoinRequest | null;
  enter: () => void;
};

export class Gate {
  private readonly device: string;
  private readonly peers = new Set<Peer>();
  private readonly granted = new Map<string, Peer>();
  private readonly denied = new Set<string>();
  private readonly blocked = new Map<string, number>();
  private readonly listeners = new Set<() => void>();
  private key: string | null;
  private isDenied = false;
  private isClosed = false;
  private ticker?: ReturnType<typeof setInterval>;
  private snapshot: GateSnapshot;

  constructor(private readonly options: GateOptions) {
    this.key = options.key;
    this.device = options.device ?? crypto.randomUUID();
    this.snapshot = this.buildSnapshot();
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  getSnapshot = (): GateSnapshot => this.snapshot;

  guard(link: RawLink): Link {
    const peers = new Map<string, Peer>();
    return {
      start: (handlers) => {
        this.ticker ??= setInterval(() => this.tick(), GATE_TICK_MS);
        link.start({
          onJoin: (id) => {
            if (this.checkOver()) return;
            const peer: Peer = {
              link,
              id,
              isMember: false,
              isTrusted: false,
              version: PROTOCOL,
              proof: null,
              request: null,
              enter: () => handlers.onJoin(id),
            };
            this.blocked.clear();
            peers.set(id, peer);
            this.peers.add(peer);
            this.greet(peer);
            this.emit();
          },
          onLeave: (id) => {
            const peer = peers.get(id);
            if (!peer) return;
            peers.delete(id);
            this.forget(peer);
            if (peer.isTrusted) handlers.onLeave(id);
            this.emit();
          },
          onMessage: (id, message) => {
            const peer = peers.get(id);
            if (!peer || this.isClosed) return;
            if (isGateMessage(message)) this.handle(peer, message);
            else if (peer.isTrusted) handlers.onMessage(id, message);
          },
          onBlocked: (id) => {
            this.blocked.set(id, Date.now());
            this.emit();
          },
          onBlob: (id, hash, blob) => {
            if (!this.isClosed && peers.get(id)?.isTrusted)
              handlers.onBlob(id, hash, blob);
          },
          onProgress: (hash, id) => {
            if (peers.get(id)?.isTrusted) handlers.onProgress(hash, id);
          },
        });
      },
      send: (message, id) => {
        if (this.isClosed) return;
        for (const peer of peers.values())
          if (peer.isTrusted && (!id || id === peer.id))
            link.send(message, peer.id);
      },
      sendBlob: async (hash, blob, id) => {
        if (!this.isClosed && peers.get(id)?.isTrusted)
          await link.sendBlob(hash, blob, id);
      },
      probe: () => {
        if (!this.checkOver()) link.probe();
      },
      close: () => link.close(),
    };
  }

  admit(device: string): void {
    const peer = [...this.peers].find(
      ({ request }) => request?.device === device,
    );
    if (peer) this.grant(peer, device);
    this.emit();
  }

  deny(device: string): void {
    this.denied.add(device);
    for (const peer of this.peers) {
      if (peer.request?.device !== device) continue;
      peer.request = null;
      peer.link.send({ t: "deny" }, peer.id);
    }
    this.emit();
  }

  async announceEnd(clear: boolean, waitMs: number): Promise<void> {
    this.isClosed = true;
    const trusted = () => [...this.peers].filter((peer) => peer.isTrusted);
    trusted().forEach(({ link, id }) => link.send({ t: "end", clear }, id));
    for (
      let waited = 0;
      waited < waitMs && trusted().length > 0;
      waited += LEAVE_POLL_MS
    )
      await new Promise((resolve) => setTimeout(resolve, LEAVE_POLL_MS));
  }

  stop(): void {
    this.isClosed = true;
    clearInterval(this.ticker);
    this.listeners.clear();
  }

  private handle(peer: Peer, message: GateMessage): void {
    if (message.t === "proof" || message.t === "knock") {
      peer.version = message.v ?? 1;
      if (peer.version !== PROTOCOL) return this.emit();
    }
    switch (message.t) {
      case "proof":
        if (
          typeof message.proof !== "string" ||
          typeof message.identity !== "string"
        )
          return;
        peer.proof = { identity: message.identity, signature: message.proof };
        this.check(peer);
        if (peer.isTrusted && !message.known) this.sendProof(peer);
        break;
      case "knock":
        this.answer(peer, message);
        break;
      case "admit":
        if (
          this.key ||
          typeof message.key !== "string" ||
          codeOf(message.key) !== this.options.code
        )
          return;
        this.key = message.key;
        this.options.onKey(message.key);
        this.peers.forEach((other) => this.check(other));
        this.peers.forEach((other) => this.sendProof(other));
        break;
      case "deny":
        if (!this.key && peer.isMember) this.isDenied = true;
        break;
      case "end":
        if (peer.isTrusted) this.options.onEnd(message.clear === true);
        return;
    }
    this.emit();
  }

  private answer(
    peer: Peer,
    { device, role }: Extract<GateMessage, { t: "knock" }>,
  ): void {
    if (!this.key || peer.isTrusted || !isRole(role)) return;
    if (typeof device !== "string" || device.length > 64) return;
    const granted = this.granted.get(device);
    if (granted) {
      if (granted === peer) this.grant(peer, device);
      return;
    }
    if (this.denied.has(device)) {
      peer.link.send({ t: "deny" }, peer.id);
      return;
    }
    if (role === "remote" && this.options.claim())
      return this.grant(peer, device);
    peer.request = { device, role, number: numberOf(device) };
  }

  private grant(peer: Peer, device: string): void {
    if (!this.key) return;
    this.granted.set(device, peer);
    for (const other of this.peers)
      if (other.request?.device === device) other.request = null;
    peer.link.send({ t: "admit", key: this.key }, peer.id);
  }

  private check(peer: Peer): void {
    if (peer.isTrusted) return;
    if (!peer.isMember) {
      peer.isMember = this.isProven(peer);
      if (peer.isMember && !this.key) this.greet(peer);
    }
    if (!peer.isMember || !this.key) return;
    peer.isTrusted = true;
    peer.request = null;
    peer.enter();
  }

  private isProven({ link, id, proof }: Peer): boolean {
    const binding = link.binding(id);
    return (
      binding !== null &&
      proof !== null &&
      codeOfIdentity(proof.identity) === this.options.code &&
      isSigned(proof.identity, proof.signature, {
        from: binding.peer,
        to: binding.own,
      })
    );
  }

  private greet(peer: Peer): void {
    if (this.key) this.sendProof(peer);
    else if (peer.isMember && !this.isDenied)
      peer.link.send(
        {
          t: "knock",
          device: this.device,
          role: this.options.role,
          v: PROTOCOL,
        },
        peer.id,
      );
  }

  private sendProof(peer: Peer): void {
    const binding = peer.link.binding(peer.id);
    if (!this.key || !binding) return;
    peer.link.send(
      {
        t: "proof",
        identity: identityOf(this.key),
        proof: sign(this.key, { from: binding.own, to: binding.peer }),
        known: peer.isTrusted,
        v: PROTOCOL,
      },
      peer.id,
    );
  }

  private forget(peer: Peer): void {
    this.peers.delete(peer);
    for (const [device, granted] of this.granted)
      if (granted === peer) this.granted.delete(device);
  }

  private tick(): void {
    if (this.checkOver()) return;
    for (const peer of this.peers) if (!peer.isTrusted) this.greet(peer);
    this.forgetOldBlocks();
  }

  private forgetOldBlocks(): void {
    const old = [...this.blocked].filter(
      ([, at]) => Date.now() - at > BLOCKED_MS,
    );
    old.forEach(([id]) => this.blocked.delete(id));
    if (old.length > 0) this.emit();
  }

  private checkOver(): boolean {
    if (this.isClosed) return true;
    if (!this.options.isOver()) return false;
    this.isClosed = true;
    this.options.onExpire();
    return true;
  }

  private emit(): void {
    this.snapshot = this.buildSnapshot();
    this.listeners.forEach((listener) => listener());
  }

  private buildSnapshot(): GateSnapshot {
    const requests = new Map<string, JoinRequest>();
    for (const { request } of this.peers)
      if (request) requests.set(request.device, request);
    return {
      isIn: this.key !== null,
      isAsking:
        this.key === null && [...this.peers].some(({ isMember }) => isMember),
      isDenied: this.isDenied && this.key === null,
      number: numberOf(this.device),
      requests: [...requests.values()],
      problem: this.findProblem(),
    };
  }

  private findProblem(): Problem | null {
    const versions = [...this.peers].map(({ version }) => version);
    if (versions.some((version) => version > PROTOCOL)) return "self-outdated";
    if (versions.some((version) => version < PROTOCOL)) return "peer-outdated";
    return this.blocked.size > 0 ? "blocked" : null;
  }
}

function numberOf(device: string): number {
  return 100 + (parseInt(digest({ device }).slice(0, 8), 16) % 900);
}

function isRole(role: unknown): role is Role {
  return role === "display" || role === "remote";
}

function isGateMessage(message: Message | GateMessage): message is GateMessage {
  return ["proof", "knock", "admit", "deny", "end"].includes(message?.t);
}
