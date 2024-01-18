import {resolve} from "path";
import {defineConfig, externalizeDepsPlugin, splitVendorChunkPlugin} from "electron-vite";
import vue from "@vitejs/plugin-vue";

export default defineConfig({
  main: {
    resolve: {
      alias: {
        "@build": resolve("build"),
        "@types": resolve("src/types")
      }
    },
    plugins: [externalizeDepsPlugin({exclude: ["d3"]})],
    build: {
      rollupOptions: {
        input: {
          index: resolve(__dirname, "src/main/index.ts"),
          image: resolve(__dirname, "src/main/workers/image.ts"),
          logparser: resolve(__dirname, "src/main/workers/logparser.ts"),
          worker: resolve(__dirname, "src/main/workers/worker.ts")
        }
      }
    }
  },
  preload: {
    resolve: {
      alias: {
        "@types": resolve("src/types")
      }
    },
    plugins: [externalizeDepsPlugin({exclude: ["d3"]})]
  },
  renderer: {
    resolve: {
      alias: {
        "@renderer": resolve("src/renderer/src"),
        "@types": resolve("src/types"),
        "~bootstrap": resolve(__dirname, "node_modules/bootstrap"),
        "~bootstrap-icons": resolve(__dirname, "node_modules/bootstrap-icons"),
        vue: "vue/dist/vue.esm-bundler.js"
      }
    },
    plugins: [vue(), splitVendorChunkPlugin()]
  }
});
