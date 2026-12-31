import "./styles.css";

import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";

import { isCode, normalizeCode } from "./core/ids";
import { claimDisplayRoom, displayRoom, lastRemoteRoom } from "./core/session";
import { registerWorker } from "./lib/register-worker";
import { JoinScreen } from "./phone/join-screen";

const PHONE_QUERY = "(pointer: coarse) and (max-width: 820px)";

document.documentElement.classList.add("dark");
void resolveScreen().then((screen) =>
  createRoot(document.getElementById("root")!).render(screen),
);

registerWorker();

async function resolveScreen(): Promise<ReactNode> {
  const [, section, param] = location.pathname.split("/");
  if (section === "r") {
    const code = normalizeCode(param ?? "");
    return isCode(code) ? openRemote(code) : <JoinScreen />;
  }
  if (section === "screen") {
    const code = normalizeCode(param ?? "");
    if (isCode(code)) claimDisplayRoom(code);
    return openDisplay();
  }
  if (section && isCode(section) && section !== displayRoom()) {
    history.replaceState(null, "", `/r/${section}`);
    return openRemote(section);
  }
  const isOwnRoom = section !== undefined && isCode(section);
  const wantsRemote =
    section === "remote" ||
    (!isOwnRoom && window.matchMedia(PHONE_QUERY).matches);
  if (!wantsRemote) return openDisplay();

  const code = lastRemoteRoom();
  if (!code || !isCode(code)) return <JoinScreen />;
  history.replaceState(null, "", `/r/${code}`);
  return openRemote(code);
}

async function openDisplay(): Promise<ReactNode> {
  const { default: DisplayApp } = await import("./display/display-app");
  return <DisplayApp />;
}

async function openRemote(code: string): Promise<ReactNode> {
  const { default: RemoteApp } = await import("./phone/remote-app");
  return <RemoteApp code={code} />;
}
