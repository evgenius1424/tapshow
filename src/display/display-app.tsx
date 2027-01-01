import { useEffect, useMemo, useState } from "react";

import {
  Archive,
  ArchiveRestore,
  ClipboardPaste,
  Expand,
  Eye,
  EyeOff,
  Link,
  ListChecks,
  MonitorUp,
  Plus,
  Power,
  Smartphone,
} from "lucide-react";

import { Toaster } from "@/ui/sonner";

import { readDrop } from "../core/drop";
import {
  becomeScreen,
  displayRoom,
  openSession,
  remoteUrl,
} from "../core/session";
import type { Item } from "../core/types";
import { useGate, useSnapshot } from "../lib/use-engine";
import { isDesktop } from "../lib/device";
import { useWakeLock } from "../lib/use-wake-lock";
import { AddSheet } from "../shared/add-sheet";
import { copyLink } from "../shared/copy-link";
import { EndSheet } from "../shared/end-sheet";
import { JoinRequests } from "../shared/join-requests";
import { LinkForm } from "../shared/link-form";
import { Sheet } from "../shared/sheet";
import { pickBackup, saveBackup } from "../shared/backup";
import { type Action, CommandMenu, MenuKeys } from "../shared/command-menu";
import { usePaste } from "../shared/use-paste";
import { useAddContent } from "../shared/use-add-content";
import { Waiting } from "../shared/waiting";
import { AwakeVideo } from "./awake-video";
import { Overlay } from "./overlay";
import { Pairing } from "./pairing";
import { Stage } from "./stage";

const OVERLAY_MS = 2_500;
const EDITOR_PRELOAD_MS = 1_000;
const EDITOR_ID = "deck-editor";
const CHROME_CLASS =
  "absolute inset-x-[max(1rem,env(safe-area-inset-left),env(safe-area-inset-right))] bottom-[max(1rem,env(safe-area-inset-bottom))] flex flex-wrap items-end justify-between gap-3 sm:inset-x-[max(1.5rem,env(safe-area-inset-left),env(safe-area-inset-right))] sm:bottom-[max(1.5rem,env(safe-area-inset-bottom))]";
const BUTTONS_CLASS =
  "grid w-full grid-cols-2 gap-2 text-sm *:first:nth-last-[odd]:col-span-2 sm:ml-auto sm:flex sm:w-auto";

const loadRemote = () => import("../phone/remote-app");

const session = openSession("display", displayRoom());
const { engine, gate } = session;
history.replaceState(null, "", "/screen");

export default function DisplayApp() {
  const { room, deck, decks, devices, ready, upcoming } = useSnapshot(engine);
  const { isIn } = useGate(gate);
  const [isDropping, setIsDropping] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [isOpeningRoom, setIsOpeningRoom] = useState(false);
  const [isEnding, setIsEnding] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [editor, setEditor] = useState<Awaited<
    ReturnType<typeof loadRemote>
  > | null>(null);
  const edit = () => {
    setIsEditing(true);
    if (!editor) void loadRemote().then(setEditor, () => undefined);
  };
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { addFiles, addWords } = useAddContent(engine);
  const isActive = useRecentActivity();
  const linked = devices.some(({ role }) => role === "remote");
  const live = useMemo(
    () => deck?.items.find((item) => item.id === room.live) ?? null,
    [deck, room.live],
  );
  const next = useMemo(
    () => nextItems(deck?.items ?? [], room.live, upcoming),
    [deck, room.live, upcoming],
  );
  const hasStage = live !== null || room.blank;
  const url = remoteUrl(engine.code);

  const isOnlyScreen = !devices.some(({ role }) => role === "display");
  const visible = room.blank ? null : room.live;
  const [lastVisible, setLastVisible] = useState(visible);
  if (visible !== lastVisible) {
    setLastVisible(visible);
    if (visible && isOnlyScreen) setIsEditing(false);
  }

  const isHeldAwake = useWakeLock();
  useEffect(() => {
    const timer = setTimeout(
      () => void loadRemote().then(setEditor, () => undefined),
      EDITOR_PRELOAD_MS,
    );
    return () => clearTimeout(timer);
  }, []);
  useKeyboard();

  const { paste, nameSheet } = usePaste(engine, !isEditing, () =>
    setIsAdding(false),
  );

  const drop = (event: React.DragEvent) => {
    event.preventDefault();
    setIsDropping(false);
    setIsAdding(false);
    void readDrop(event.dataTransfer).then(addFiles);
  };

  const becomeRemote = () => location.assign(isOnlyScreen ? "/remote" : url);

  const actions: Action[] = [
    { label: "Add content", icon: Plus, run: () => setIsAdding(true) },
    { label: "Paste picture or words", icon: ClipboardPaste, run: paste },
    {
      label: "Edit deck",
      icon: ListChecks,
      run: edit,
    },
    ...(deck
      ? [
          {
            label: "Back up this deck",
            icon: Archive,
            run: () => void saveBackup(engine, "deck"),
          },
        ]
      : []),
    {
      label: "Restore a backup",
      icon: ArchiveRestore,
      run: () => pickBackup(addFiles),
    },
    { label: "Copy link", icon: Link, run: () => void copyLink(url) },
    ...(document.fullscreenEnabled
      ? [
          {
            label: "Full screen",
            icon: Expand,
            keys: "F",
            run: toggleFullscreen,
          },
        ]
      : []),
    {
      label: room.blank ? "Show the screen again" : "Black screen",
      icon: room.blank ? Eye : EyeOff,
      keys: "B",
      run: () => engine.setBlank(!room.blank),
    },
    {
      label: "Use as the remote instead",
      icon: Smartphone,
      run: becomeRemote,
    },
    {
      label: "Show another room here",
      icon: MonitorUp,
      run: () => setIsOpeningRoom(true),
    },
    { label: "End room", icon: Power, run: () => setIsEnding(true) },
  ];

  if (!isIn) return <Waiting gate={gate} exitUrl="/remote" />;

  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();
        setIsDropping(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setIsDropping(false);
      }}
      onDrop={drop}
    >
      <main
        data-active={isActive}
        className="relative h-dvh w-full overflow-hidden bg-black text-white select-none"
        style={{ cursor: isActive ? "default" : "none" }}
        onDoubleClick={toggleFullscreen}
      >
        {!isHeldAwake && <AwakeVideo />}
        <Stage
          engine={engine}
          item={live}
          upcoming={next}
          blank={room.blank}
          paused={room.paused}
        />
        {ready && !hasStage && (
          <Pairing
            url={url}
            linked={linked}
            count={deck?.items.length ?? 0}
            onAdd={() => setIsAdding(true)}
            onEdit={edit}
            onCopy={() => void copyLink(url)}
            hasDeck={deck !== null}
            hasOtherDecks={decks.length > 0}
            onSwitch={becomeRemote}
          />
        )}
        <div className={CHROME_CLASS}>
          {hasStage && <Overlay url={url} linked={linked} />}
          {ready && (
            <div data-chrome className={BUTTONS_CLASS}>
              {room.blank && (
                <ChromeButton onClick={() => engine.setBlank(false)}>
                  Show again
                </ChromeButton>
              )}
              {hasStage && (
                <>
                  <ChromeButton onClick={() => setIsAdding(true)}>
                    Add content
                  </ChromeButton>
                  <ChromeButton onClick={edit}>Edit deck</ChromeButton>
                  <ChromeButton onClick={() => void copyLink(url)}>
                    Copy link
                  </ChromeButton>
                </>
              )}
              <ChromeButton onClick={() => setIsEnding(true)}>
                End room
              </ChromeButton>
              {document.fullscreenEnabled && (
                <ChromeButton onClick={toggleFullscreen}>
                  Full screen
                </ChromeButton>
              )}
              {isDesktop && (
                <ChromeButton
                  aria-label="Command menu"
                  onClick={() => setIsMenuOpen(true)}
                >
                  <MenuKeys />
                </ChromeButton>
              )}
            </div>
          )}
        </div>
        {isDropping && (
          <div className="pointer-events-none absolute inset-6 grid place-items-center rounded-3xl border-2 border-dashed border-white/60 bg-black/70 text-3xl font-medium">
            Drop to add to the deck
          </div>
        )}
      </main>
      <AddSheet
        open={isAdding}
        onOpenChange={setIsAdding}
        onFiles={(files) => {
          setIsAdding(false);
          void addFiles(files);
        }}
        onWords={(text) => {
          setIsAdding(false);
          void addWords(text);
        }}
        onPaste={paste}
      >
        <button
          type="button"
          onClick={() => {
            setIsAdding(false);
            edit();
          }}
          className="mt-4 block w-full text-center text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
        >
          See and edit everything in the deck
        </button>
      </AddSheet>
      {nameSheet}
      <Sheet
        open={isOpeningRoom}
        onOpenChange={setIsOpeningRoom}
        title="Show another room here"
        description="Paste the room's link. This device becomes one of its screens once the host allows it."
      >
        <LinkForm onCode={becomeScreen} />
      </Sheet>
      <EndSheet session={session} open={isEnding} onOpenChange={setIsEnding} />
      {!linked && <JoinRequests gate={gate} />}
      {isEditing ? (
        <div
          id={EDITOR_ID}
          className="fixed inset-0 z-40 animate-in bg-background duration-120 ease-out fade-in"
        >
          {editor && (
            <editor.Remote engine={engine} onExit={() => setIsEditing(false)} />
          )}
        </div>
      ) : (
        <CommandMenu
          engine={engine}
          open={isMenuOpen}
          onOpenChange={setIsMenuOpen}
          placeholder="What do you want to do?"
          actions={actions}
        />
      )}
      <Toaster theme="dark" position="top-center" />
    </div>
  );
}

function ChromeButton(props: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="rounded-full screen-chrome bg-white/12 px-4 py-2 font-medium whitespace-nowrap text-white/80 backdrop-blur-md hover:bg-white/25 hover:text-white active:scale-97 pointer-coarse:min-h-11"
      onDoubleClick={(event) => event.stopPropagation()}
      {...props}
    />
  );
}

function nextItems(
  items: Item[],
  live: string | null,
  upcoming: string[],
): Item[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const index = items.findIndex(({ id }) => id === live);
  const near = [items[index + 1], items.at(index - 1)];
  const next = [...upcoming.map((id) => byId.get(id)), ...near];
  return next.filter(
    (item) => item !== undefined && item.id !== live,
  ) as Item[];
}

function useRecentActivity(): boolean {
  const [isActive, setIsActive] = useState(false);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const rest = () => {
      if (document.querySelector("[data-chrome]:hover")) wake();
      else setIsActive(false);
    };
    const wake = () => {
      setIsActive(true);
      clearTimeout(timer);
      timer = setTimeout(rest, OVERLAY_MS);
    };
    window.addEventListener("pointermove", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, []);
  return isActive;
}

function useKeyboard(): void {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (document.getElementById(EDITOR_ID)) return;
      if (isTyping(event.target)) return;
      if (event.key === "Enter" && isControl(event.target)) return;
      const action = {
        ArrowRight: () => engine.step(1),
        PageDown: () => engine.step(1),
        ArrowLeft: () => engine.step(-1),
        PageUp: () => engine.step(-1),
        b: () => engine.setBlank(!engine.getSnapshot().room.blank),
        ".": () => engine.setBlank(!engine.getSnapshot().room.blank),
        f: toggleFullscreen,
        Enter: toggleFullscreen,
      }[event.key];
      if (!action) return;
      event.preventDefault();
      action();
    };
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, []);
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("input, textarea, [role=dialog]") !== null
  );
}

function isControl(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("button, a") !== null;
}

function toggleFullscreen(): void {
  const change = document.fullscreenElement
    ? document.exitFullscreen()
    : document.documentElement.requestFullscreen?.();
  change?.catch(() => undefined);
}
