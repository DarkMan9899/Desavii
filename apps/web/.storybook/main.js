/**
 * Storybook configuration (design-tooling setup, brief step 4) — minimal
 * smoke setup for isolated development of TOP backgrounds, listing cards,
 * header UI, and future visual/motion components. The Vite builder loads
 * the app's own vite.config.js (path alias + SCSS token loadPaths) by
 * itself, so a story never resolves tokens differently than the real app
 * does and nothing is repeated here.
 *
 * ES module: Storybook 10 no longer loads a CommonJS main file.
 */

/** @type { import('@storybook/react-vite').StorybookConfig } */
export default {
  stories: ['../src/**/*.stories.@(js|jsx)'],
  addons: ['@storybook/addon-docs', '@storybook/addon-a11y'],
  framework: {
    name: '@storybook/react-vite',
    options: {},
  },
  core: {
    disableTelemetry: true,
  },
};
