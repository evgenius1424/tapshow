import "./styles.css";

import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";

import {
  codeFromLink,
  hasEnded,
  lastRemoteRoom,
  remoteUrl,
} from "./core/session";
import { registerWorker } from "./lib/register-worker";
import { JoinScreen } from "./phone/join-screen";

const PHONE_QUERY = "(pointer: coarse) and (max-width: 820px)";
const OLD_CODE = /^[A-Z2-9]{6}$/;

document.documentElement.classList.add("dark");
void resolveScreen().then((screen) =>
  createRoot(document.getElementById("root")!).render(screen),
);

registerWorker();
window.addEventListener("hashchange", () => location.reload());

async function resolveScreen(): Promise<ReactNode> {
  const [, section = "", oldCode = ""] = location.pathname.split("/");
  if (section === "screen") return openDisplay();
  if (section === "decks") return openDecks();
  if (OLD_CODE.test(section) || (section === "r" && OLD_CODE.test(oldCode)))
    return <JoinScreen intro="outdated" />;
  if (section === "r") {
    const code = codeFromLink(location.hash);
    return code && !hasEnded(code) ? (
      openRemote(code)
    ) : (
      <JoinScreen intro="ended" />
    );
  }
  const wantsRemote =
    section === "remote" || window.matchMedia(PHONE_QUERY).matches;
  if (!wantsRemote) return openDisplay();

  const code = lastRemoteRoom();
  if (!code)
    return (
      <JoinScreen intro={location.search === "?ended" ? "ended" : "start"} />
    );
  history.replaceState(null, "", remoteUrl(code));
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

async function openDecks(): Promise<ReactNode> {
  const { LocalDecks } = await import("./phone/remote-app");
  return <LocalDecks />;
}
