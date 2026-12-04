import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { startBridgeHub, type RunningHub } from './scripts/devBridge.ts';

/**
 * In plain `pnpm dev` (browser, no Rust), run the Node bridge hub inside the
 * Vite dev server. Under `tauri dev` the Rust ws_bridge owns the port instead.
 */
function devBridge(): Plugin {
  let hub: RunningHub | undefined;
  return {
    name: 'mentor-dev-bridge',
    apply: 'serve',
    async configureServer(server) {
      if (process.env.TAURI_ENV_PLATFORM) return;
      const logger = server.config.logger;
      try {
        hub = await startBridgeHub({ log: (m) => logger.info(m) });
        logger.info(`[bridge] dev hub listening on ws://127.0.0.1:${hub.port}`);
      } catch (err) {
        logger.warn(`[bridge] not started (${(err as Error).message}); is another bridge already running?`);
      }
      server.httpServer?.once('close', () => void hub?.close());
    },
  };
}

export default defineConfig({
  // GitHub Pages serves the web preview from /<repo>/; the desktop app uses /.
  base: process.env.PAGES_BASE ?? '/',
  plugins: [react(), devBridge()],
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    host: 'localhost',
    watch: { ignored: ['**/src-tauri/**'] },
  },
});
