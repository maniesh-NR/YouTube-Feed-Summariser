import tailwindcss from '@tailwindcss/vite';
import solidPlugin from 'vite-plugin-solid';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {defineConfig} from 'vite';

const configDir = path.dirname(fileURLToPath(import.meta.url));

export function resolveDefaultDevHost(env: Record<string, string | undefined> = process.env): string {
  const override = String(env.VITE_DEV_HOST || '').trim();
  if (override) return override;
  const isManagedSandbox = Boolean(env.K_SERVICE || env.APPLET_ID || env.GOOGLE_RUNTIME);
  return isManagedSandbox ? '0.0.0.0' : '127.0.0.1';
}

export default defineConfig(() => {
  return {
    plugins: [solidPlugin(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(configDir, '.'),
      },
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            const normalized = id.replace(/\\/g, '/');
            if (normalized.includes('/node_modules/solid-js/')) return 'vendor-solid';
            if (normalized.includes('/node_modules/lucide-solid/')) return 'vendor-icons';
            if (normalized.includes('/node_modules/motion/')) return 'vendor-motion';
            if (normalized.includes('/src/utils/helpers/')) return 'shared-helpers';
            if (normalized.includes('/src/data/mock-videos')) return 'mock-data';
          },
        },
      },
    },
    server: {
      host: resolveDefaultDevHost(),
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch:
        process.env.DISABLE_HMR === 'true'
          ? null
          : {
              ignored: [
                '**/userscript/**',
                '**/sandbox-storage/**',
                '**/YouTube-Feed-Summariser/**',
                '**/youtube-feed-summariser.user.js',
                '**/test_*.js',
              ],
            },
    },
  };
});
