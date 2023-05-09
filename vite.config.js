const Path = require("path");
const vuePlugin = require("@vitejs/plugin-vue");

const {defineConfig} = require("vite");

/**
 * https://vitejs.dev/config
 */
const config = defineConfig({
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
      "~bootstrap": Path.resolve(__dirname, "node_modules/bootstrap"),
      "~bootstrap-icons": Path.resolve(__dirname, "node_modules/bootstrap-icons"),
      vue: "vue/dist/vue.esm-bundler.js"
    }
  }
});

module.exports = config;
