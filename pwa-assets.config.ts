import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Generates the PWA icons in public/ from the coin-stack logo.
// Run `npm run generate-pwa-assets` after changing public/icon.svg; commit the PNGs.
export default defineConfig({
  preset: minimal2023Preset,
  images: ['public/icon.svg'],
});
