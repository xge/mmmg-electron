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
  <div id="toolbar-container">
    <div>Frame 12</div>
    <div>Frame 13</div>
    <div>Frame 14</div>
  </div>
</template>

<style lang="scss" scoped>
  #toolbar-container {
    display: flex;
    width: 100vw;
    border-bottom: 2px solid var(--bs-secondary);
  }
</style>
