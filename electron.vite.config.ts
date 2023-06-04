import {resolve} from "path";
import {defineConfig, externalizeDepsPlugin, splitVendorChunkPlugin} from "electron-vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin()],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, "src/main/index.ts"),
          image: resolve(__dirname, "src/main/workers/image.ts"),
          logparser: resolve(__dirname, "src/main/workers/logparser.ts")
        }
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()]
  },
  renderer: {
    resolve: {
      alias: {
        "@": resolve("src/renderer/src"),
        "~bootstrap": resolve(__dirname, "node_modules/bootstrap"),
        "~bootstrap-icons": resolve(__dirname, "node_modules/bootstrap-icons"),
        vue: "vue/dist/vue.esm-bundler.js"
      }
    },
    plugins: [vue(), splitVendorChunkPlugin()]
  }
});
