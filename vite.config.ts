import { defineConfig, loadEnv } from "vite";
import { readingsPlugin } from "./server/readings";
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "OPENAI_");
  const key = process.env.OPENAI_API_KEY || env.OPENAI_API_KEY || "";
  const model = process.env.OPENAI_MODEL || env.OPENAI_MODEL || "gpt-4o-mini";
  return {
    plugins: [readingsPlugin(key, model)],
    // The readings cache is written by the server; don't reload the page.
    server: {
      host: "localhost",
      port: 5173,
      strictPort: true,
      watch: { ignored: ["**/server/readings-cache.json"] },
    },
    preview: { host: "localhost" },
  };
});
