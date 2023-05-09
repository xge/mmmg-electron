const Path = require("path");
const vuePlugin = require("@vitejs/plugin-vue");
const {fileURLToPath, URL} = require("node:url");
const {defineConfig} = require("vite");
import pkg from "./package.json";

/**
 * https://vitejs.dev/config
 */
export default defineConfig({
  root: Path.join(__dirname, "src", "renderer"),
  publicDir: "public",
  server: {
    port: 8080
  },
  open: false,
  build: {
    outDir: Path.join(__dirname, "build", "renderer"),
    emptyOutDir: true
  },
  plugins: [vuePlugin()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src/renderer", import.meta.url)),
      "~bootstrap": Path.resolve(__dirname, "node_modules/bootstrap"),
      "~bootstrap-icons": Path.resolve(__dirname, "node_modules/bootstrap-icons"),
      vue: "vue/dist/vue.esm-bundler.js"
    }
  }
});
