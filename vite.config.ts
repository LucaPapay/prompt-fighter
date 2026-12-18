import tailwindcss from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";
import vue from "@vitejs/plugin-vue";
import { attachGameServer } from "./server/socket.ts";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), ["OPENAI_", "TURN_SECONDS"]);
  return {
    plugins: [
      vue(),
      tailwindcss(),
      {
        name: "prompt-fighter",
        configureServer({ httpServer }) {
          if (httpServer) attachGameServer(httpServer, env);
        },
        configurePreviewServer({ httpServer }) {
          attachGameServer(httpServer, env);
        },
      },
    ],
  };
});
