import net from "node:net";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

function isPortOpen(port, host = "127.0.0.1") {
  return new Promise((resolve) => {
    const socket = net.createConnection({ port, host });
    socket.setTimeout(250);
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
    socket.once("timeout", () => {
      socket.destroy();
      resolve(false);
    });
  });
}

async function resolveProxyTarget() {
  if (process.env.VITE_API_PROXY_TARGET) {
    return process.env.VITE_API_PROXY_TARGET;
  }
  if (await isPortOpen(4000)) return "http://localhost:4000";
  if (await isPortOpen(4100)) return "http://localhost:4100";
  return "http://localhost:4000";
}

export default defineConfig(async ({ command }) => ({
  base: "./",
  plugins: [react()],
  server: {
    port: 4002,
    proxy: {
      "/api": {

        target:
          command === "serve"
            ? await resolveProxyTarget()
            : "http://localhost:4000",
        changeOrigin: true,
      },
    },
  },
}));
