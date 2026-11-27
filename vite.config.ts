import { readFileSync } from 'node:fs';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import type { PluginOption } from 'vite';

// The shipped version lives in app.json (the .ehpk manifest); expose it to the app for the
// X-App-Version request header.
const appVersion = (JSON.parse(readFileSync(new URL('./app.json', import.meta.url), 'utf-8')) as { version: string }).version;

const evenHudFullReload = (): PluginOption => ({
	name: 'even-hud-full-reload',
	apply: 'serve',
	handleHotUpdate({ server, file }) {
		if (file.endsWith('index.html') || file.includes('/src/') || file.includes('\\src\\')) {
			server.ws.send({ type: 'full-reload', path: '*' });
			return [];
		}
	},
});

export default defineConfig({
	define: {
		__APP_VERSION__: JSON.stringify(appVersion),
	},
	plugins: [react(), evenHudFullReload()],
	base: './',
	server: {
		host: true,
		port: 5173,
	},
	build: {
		outDir: 'dist',
		sourcemap: true,
		target: 'es2022',
		chunkSizeWarningLimit: 800,
	},
	test: {
		environment: 'jsdom',
		globals: true,
		setupFiles: ['./tests/setup.ts'],
	},
});
