import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import type { HtmlTagDescriptor, Plugin } from "vite";
import { defineConfig } from "vitest/config";

const PRELOADED = /^assets\/(display-app|remote-app|onest-latin-wght)[^/]*$/;

export default defineConfig({
  plugins: [react(), tailwindcss(), instantLoad()],
  resolve: { tsconfigPaths: true },
  build: { target: "es2022" },
  test: { include: ["src/**/*.test.ts"] },
});

function instantLoad(): Plugin {
  return {
    name: "instant-load",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler: (_html, { bundle }) => {
        const chunks = Object.values(bundle ?? {});
        const names = new Set(
          chunks.flatMap((chunk) =>
            PRELOADED.test(chunk.fileName)
              ? [
                  chunk.fileName,
                  ...(chunk.type === "chunk" ? chunk.imports : []),
                ]
              : [],
          ),
        );
        return [...names].map(preload);
      },
    },
    async writeBundle({ dir }, bundle) {
      const file = join(dir!, "sw.js");
      const assets = Object.keys(bundle)
        .filter((name) => name.startsWith("assets/"))
        .map((name) => `/${name}`)
        .sort();
      const page = await readFile(join(dir!, "index.html"), "utf8");
      const worker = await readFile(file, "utf8");
      const version = createHash("sha256")
        .update(worker + page + assets.join())
        .digest("hex")
        .slice(0, 12);
      await writeFile(
        file,
        worker
          .replace("__VERSION__", version)
          .replace('["__ASSETS__"]', JSON.stringify(assets)),
      );
    },
  };
}

function preload(name: string): HtmlTagDescriptor {
  const attrs = name.endsWith(".js")
    ? { rel: "modulepreload", crossorigin: true, href: `/${name}` }
    : {
        rel: "preload",
        as: "font",
        type: "font/woff2",
        crossorigin: true,
        href: `/${name}`,
      };
  return { tag: "link", attrs, injectTo: "head" };
}
