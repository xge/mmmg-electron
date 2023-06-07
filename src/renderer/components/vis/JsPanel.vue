<template>
  <div v-if="visible" ref="default">
    <slot name="default" />
    <slot name="headerToolbar" />
  </div>
</template>
<script lang="ts">
  import {jsPanel} from "jspanel4/es6module/jspanel.js";
  import {defineComponent} from "vue";

  export default defineComponent({
    name: "JsPanel",
    props: {
      visible: {
        type: Boolean,
        default: false
      },

      options: {
        type: Object,
        default: () => ({})
      }
    },
    emits: ["close", "update:visible"],
    data: () => ({
      panel: {} as object
    }),
    computed: {
      panelOptions() {
        return Object.assign({onclosed: this.close}, this.options);
      }
    },

    watch: {
      visible(isVisible) {
        if (isVisible) {
          this.createPanel();
        }
      }
    },

    mounted() {
      if (this.visible) {
        this.createPanel();
      }
    },

    beforeUnmount() {
      console.log("bye");
      /* @ts-ignore no types for JsPanel available */
      this.panel.close();
    },

    methods: {
      async createPanel() {
        await this.$nextTick();

        let options = Object.assign({content: this.$refs.default}, this.panelOptions);

        if (this.$slots.headerToolbar) {
          options = Object.assign({headerToolbar: this.$slots.headerToolbar()[0].el}, options);
        }
        this.panel = jsPanel.create(options);
      },

      close() {
        this.$emit("close");
        this.$emit("update:visible", false);
      }
    }
  });
</script>

<style lang="scss">
  @import "jspanel4/es6module/jspanel.css";
  .jsPanel-content {
    font-family: system-ui, sans-serif;
  }
</style>
