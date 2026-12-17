import { defineConfig } from 'vite';
import laravel from 'laravel-vite-plugin';

// Tailwind est traité par PostCSS (postcss.config.js). Les pages actuelles
// utilisent la feuille déjà compilée public/css/app.css (npm run css:build).
export default defineConfig({
    plugins: [
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.js'],
            refresh: true,
        }),
    ],
});
