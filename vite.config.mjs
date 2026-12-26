import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import cssInjectedByJs from 'vite-plugin-css-injected-by-js'

const NAME = 'ui-energy-flow' // must match node-red-dashboard-2.widgets in package.json

// Node-RED serves the folder "resources" itself. The build is committed, so that installing from GitHub works.
export default defineConfig({
  plugins: [vue(), cssInjectedByJs()],
  build: {
    outDir: 'resources',
    lib: { entry: 'ui/index.js', name: NAME, formats: ['umd'], fileName: () => `${NAME}.umd.js` },
    rollupOptions: { external: ['vue', 'vuex'], output: { globals: { vue: 'Vue', vuex: 'vuex' } } },
  },
})
