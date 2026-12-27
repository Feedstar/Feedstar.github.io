import { defineConfig } from 'astro/config';
import { liveDevelopment } from './scripts/loopback-live.mjs';
import codeBlockTransformer from './src/lib/code-block-transformer.mjs';
export default defineConfig({
  site: 'https://feedstar.github.io',
  integrations: [liveDevelopment()],
  output: 'static',
  devToolbar: { enabled: false },
  vite: { worker: { format: 'es' } },
  markdown: {
    shikiConfig: {
      themes: {
        light: 'github-light-high-contrast',
        dark: 'github-dark-high-contrast',
      },
      defaultColor: 'dark',
      transformers: [codeBlockTransformer()],
    },
  },
});
