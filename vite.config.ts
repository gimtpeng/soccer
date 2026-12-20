import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
// @ts-expect-error Pure Node ESM multiplayer WebSocket server module
import { attachMultiplayerWebSocketServer } from './server/multiplayerCore.mjs';

function webkickMultiplayerPlugin(): Plugin {
  return {
    name: 'webkick-multiplayer-ws',
    configureServer(server) {
      if (server.httpServer) {
        attachMultiplayerWebSocketServer(server.httpServer, '/ws-multiplayer');
      }
    },
    configurePreviewServer(server) {
      if (server.httpServer) {
        attachMultiplayerWebSocketServer(server.httpServer, '/ws-multiplayer');
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), webkickMultiplayerPlugin()],
  server: {
    port: 5173,
    host: true,
  },
  optimizeDeps: {
    exclude: ['@dimforge/rapier3d-compat'],
  },
  build: {
    chunkSizeWarningLimit: 950,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.indexOf('node_modules') !== -1) {
            if (id.indexOf('three') !== -1 || id.indexOf('@react-three') !== -1) return 'vendor-three';
            if (id.indexOf('rapier') !== -1) return 'vendor-rapier';
            if (id.indexOf('lucide-react') !== -1) return 'vendor-icons';
            if (id.indexOf('react') !== -1 || id.indexOf('zustand') !== -1) return 'vendor-react';
          }
          if (id.indexOf('src/data/leagues/') !== -1) return 'league-rosters';
        },
      },
    },
  },
});

