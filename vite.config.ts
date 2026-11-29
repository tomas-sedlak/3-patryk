import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: {
    alias: [{
      // Explicitly select Prisma's Worker entry: nodejs_compat also enables the
      // "node" export condition, which otherwise selects its filesystem loader.
      find: /^@prisma\/client$/,
      replacement: fileURLToPath(new URL("./node_modules/@prisma/client/wasm.js", import.meta.url)),
    }],
  },
  plugins: [
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
