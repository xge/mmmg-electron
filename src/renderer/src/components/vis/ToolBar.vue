<script lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {defineComponent} from "vue";

  export default defineComponent({
    name: "ToolBar",
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    }
  });
</script>

<template>
  <div id="toolbar-container"></div>
</template>

<style lang="scss" scoped>
  #toolbar-container {
    width: 100vw;
    height: 25px;
    background-color: fuchsia;
  }
</style>
