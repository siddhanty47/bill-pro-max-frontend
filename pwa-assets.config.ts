import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config';

// Generates the PWA icons in public/ from the coin-stack logo.
// Run `npm run generate-pwa-assets` after changing public/icon.svg; commit the PNGs.
// Home-screen icons (iPhone, Android maskable) sit on black like other dark app icons, with the
// logo larger than the preset's default padding. Maskable keeps the logo inside the 80% safe
// circle so round launcher masks never clip it.
const dark = { background: '#000000', alpha: false };

export default defineConfig({
  preset: {
    ...minimal2023Preset,
    maskable: { sizes: [512], padding: 0.22, resizeOptions: dark },
    apple: { sizes: [180], padding: 0.14, resizeOptions: dark },
  },
  images: ['public/icon.svg'],
});
