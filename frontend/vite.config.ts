import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const productionHostFallback: Plugin = {
  name: 'replace-react-router-non-browser-localhost-fallback',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (!id.includes('/node_modules/react-router/')) return null;
    // React Router uses this only when no browser location exists. Keep any
    // non-browser fallback on a reserved domain so production assets contain
    // no localhost URL; browser requests still use window.location.
    const normalized = code.replaceAll('"http://localhost"', '"https://example.invalid"');
    return normalized === code ? null : { code: normalized, map: null };
  },
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), ...(mode === 'production' ? [productionHostFallback] : [])],
  build: { rollupOptions: { output: { manualChunks(id) {
    if (id.includes('/node_modules/zrender/')) return 'chart-renderer';
    if (id.includes('/node_modules/echarts/')) return 'chart-engine';
  } } } },
  server: {
    port: 8081,
    strictPort: true,
    proxy: {
      '/api': {
        target: 'http://localhost:5001',
        changeOrigin: true,
      },
    },
  },
}));
