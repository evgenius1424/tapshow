import type { LucideIcon } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/ui/dialog";
import { Kbd, KbdGroup } from "@/ui/kbd";

import type { Engine } from "../core/engine";
import type { Item } from "../core/types";
import { menuKeys } from "../lib/device";
import { fold } from "../phone/filter";
import { Thumb } from "../phone/item-grid";

const MAX_RESULTS = 50;
const ROW_CLASS = "gap-3 rounded-xl px-3 py-2.5 text-base";

export type Action = {
  label: string;
  icon: LucideIcon;
  keys?: string;
  run: () => void;
};

export function CommandMenu({
  engine,
  open,
  onOpenChange,
  placeholder,
  actions,
  search,
  itemsHeading,
  onPick,
}: {
  engine: Engine;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  placeholder: string;
  actions: Action[];
  search?: (query: string) => Item[];
  itemsHeading?: string;
  onPick?: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const items = useMemo(
    () => (open && search ? search(query).slice(0, MAX_RESULTS) : []),
    [open, search, query],
  );
  const terms = fold(query).split(/\s+/).filter(Boolean);
  const matching = actions.filter(({ label }) =>
    terms.every((term) => fold(label).includes(term)),
  );

  const change = (next: boolean) => {
    setQuery("");
    onOpenChange(next);
  };

  useEffect(() => {
    const toggle = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "k") return;
      if (!(event.metaKey || event.ctrlKey) || event.altKey) return;
      event.preventDefault();
      if (
        !open &&
        document.querySelector("[role=dialog]:not([data-state=closed])")
      )
        return;
      setQuery("");
      onOpenChange(!open);
    };
    window.addEventListener("keydown", toggle);
    return () => window.removeEventListener("keydown", toggle);
  }, [open, onOpenChange]);

  const run = (action: () => void) => {
    change(false);
    action();
  };

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogContent
        showCloseButton={false}
        onCloseAutoFocus={(event) => event.preventDefault()}
        overlayClassName="animate-none!"
        className="animate-none! top-[14vh] translate-y-0 gap-0 overflow-hidden rounded-3xl bg-popover/95 p-0 shadow-2xl backdrop-blur-2xl sm:max-w-2xl"
      >
        <DialogTitle className="sr-only">Command menu</DialogTitle>
        <DialogDescription className="sr-only">{placeholder}</DialogDescription>
        <Command
          shouldFilter={false}
          loop
          className="bg-transparent **:data-[slot=command-input-wrapper]:h-16 **:data-[slot=command-input-wrapper]:gap-3 **:data-[slot=command-input-wrapper]:px-5"
        >
          <CommandInput
            autoFocus
            value={query}
            onValueChange={setQuery}
            placeholder={placeholder}
            className="h-16 text-lg"
          />
          <CommandList className="max-h-[min(56vh,30rem)] scroll-py-2 p-2">
            {items.length > 0 && (
              <CommandGroup heading={itemsHeading}>
                {items.map((item) => (
                  <CommandItem
                    key={item.id}
                    value={item.id}
                    onSelect={() => run(() => onPick?.(item.id))}
                    className={ROW_CLASS}
                  >
                    {item.kind !== "text" && (
                      <Thumb
                        engine={engine}
                        item={item}
                        className="size-9 shrink-0 rounded-lg"
                      />
                    )}
                    <span className="truncate font-medium">{item.label}</span>
                    {item.group && (
                      <span className="ml-auto shrink-0 text-sm text-muted-foreground">
                        {item.group}
                      </span>
                    )}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {matching.length > 0 && (
              <CommandGroup heading="Commands">
                {matching.map(({ label, icon: Icon, keys, run: action }) => (
                  <CommandItem
                    key={label}
                    value={`command ${label}`}
                    onSelect={() => run(action)}
                    className={ROW_CLASS}
                  >
                    <Icon className="mx-2 size-5" />
                    {label}
                    {keys && <Kbd className="ml-auto">{keys}</Kbd>}
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {items.length + matching.length === 0 && (
              <p className="py-10 text-center text-muted-foreground">
                Nothing matches &ldquo;{query}&rdquo;.
              </p>
            )}
          </CommandList>
        </Command>
      </DialogContent>
    </Dialog>
  );
}

export function MenuKeys() {
  return (
    <KbdGroup>
      {menuKeys.map((key) => (
        <Kbd key={key} className="bg-white/12 text-inherit">
          {key}
        </Kbd>
      ))}
    </KbdGroup>
  );
}
