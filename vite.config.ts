import { defineConfig } from 'vite';

export default defineConfig({
  // Relative asset paths so the built game works from any static host / sub-folder.
  base: './',
  build: {
    rolldownOptions: {
      output: {
        // Phaser (the engine, ~1.2 MB) in its own file: browsers keep it cached when only the game's code changes.
        codeSplitting: {
          groups: [{ name: 'phaser', test: /node_modules[\\/]phaser/ }],
        },
      },
    },
    // The Phaser file alone is ~1.2 MB minified; don't warn about it.
    chunkSizeWarningLimit: 1300,
  },
});
