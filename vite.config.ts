import tailwindcss from '@tailwindcss/vite';
import solidPlugin from 'vite-plugin-solid';
import path from 'path';
import {defineConfig} from 'vite';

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
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      host: resolveDefaultDevHost(),
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
