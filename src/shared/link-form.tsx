import { useState } from "react";

import { codeFromLink } from "../core/session";

export function LinkForm({ onCode }: { onCode: (code: string) => void }) {
  const [isWrong, setIsWrong] = useState(false);

  const change = (value: string) => {
    const code = codeFromLink(value);
    setIsWrong(value.trim() !== "" && !code);
    if (code) onCode(code);
  };

  return (
    <label className="block">
      <span className="sr-only">Room link</span>
      <input
        onChange={(event) => change(event.target.value)}
        placeholder="Paste a room link"
        inputMode="url"
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        className="h-14 w-full rounded-2xl border bg-card px-4 text-base outline-none placeholder:text-muted-foreground focus:border-white/40"
      />
      {isWrong && (
        <span className="mt-2 block text-sm text-muted-foreground">
          This isn't a whole room link. Copy it again and paste it here.
        </span>
      )}
    </label>
  );
}
