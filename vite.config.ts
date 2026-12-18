import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";
import { attachGameServer } from "./server/socket.ts";
import { attachBluffServer } from "./server/bluff/socket.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ["OPENAI_", "TURN_SECONDS"]);
  return {
    resolve: {
      alias: { "@": fileURLToPath(new URL("./client", import.meta.url)) },
    },
    plugins: [
      react(),
      tailwindcss(),
      {
        name: "prompt-fighter",
        configureServer({ httpServer }) {
          if (!httpServer) return;
          attachGameServer(httpServer, env);
          attachBluffServer(httpServer, env);
        },
        configurePreviewServer({ httpServer }) {
          attachGameServer(httpServer, env);
          attachBluffServer(httpServer, env);
        },
      },
    ],
  };
});
