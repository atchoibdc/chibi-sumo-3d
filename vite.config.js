import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { optimizeModelsInDir } from './scripts/optimize-models.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// https://vite.dev/config/
export default defineConfig({
  // Using relative base ensures correct asset resolution on GitHub Pages
  // regardless of repo name or domain root
  base: './',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    // Three.js alone is ~670 kB minified (~170 kB gzipped) and lives in its own cached chunk
    chunkSizeWarningLimit: 750,
    rolldownOptions: {
      output: {
        // Keep Three.js in its own long-cacheable chunk, separate from game code
        codeSplitting: {
          groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
  plugins: [
    {
      // Compress GLB geometry in the build output only (public/models stays as exported from Unity)
      name: 'optimize-glb-models',
      apply: 'build',
      async closeBundle() {
        const { before, after } = await optimizeModelsInDir(path.resolve(__dirname, 'dist/models'));
        if (before > 0) {
          console.log(`[models] total ${(before / 1048576).toFixed(2)} MB -> ${(after / 1048576).toFixed(2)} MB`);
        }
      },
    },
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
  },
});
