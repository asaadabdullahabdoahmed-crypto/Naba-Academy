import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {defineConfig, type ProxyOptions} from 'vite';

const webPreviewHost = process.env.WEB_HOST
  ?.replace(/^https?:\/\//, '')
  .replace(/\/.*$/, '')
  .replace(/^3000-/, '');

const createLocalApiProxy = (): ProxyOptions => ({
  target: 'http://localhost:4000',
  changeOrigin: true,
  configure: (proxy) => {
    proxy.on('proxyReq', (proxyRequest, request) => {
      proxyRequest.setHeader('Origin', 'http://localhost:3000');
      const cookie = request.headers.cookie;
      if (cookie) {
        proxyRequest.setHeader('Cookie', cookie);
      }
    });
  },
});

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': import.meta.dirname,
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      headers: {
        'Cache-Control': 'no-store',
        'Pragma': 'no-cache',
        'Expires': '0',
      },
      allowedHosts: [
        'localhost',
        '127.0.0.1',
        '.cloudshell.dev',
        ...(webPreviewHost ? [`3000-${webPreviewHost}`] : []),
      ],
      proxy: {
        '/api/v1': createLocalApiProxy(),
        '/health': createLocalApiProxy(),
        '/proctoring': {
          target: 'http://localhost:4000',
          changeOrigin: true,
          ws: true,
        },
      },
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
