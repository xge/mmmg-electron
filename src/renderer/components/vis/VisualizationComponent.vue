<script lang="ts">
import {defineComponent} from "vue";
import {useModuleGraphStore} from "../../stores/modulegraph";
import GlobalTimeline from "./GlobalTimeline.vue";

export default defineComponent({
  name: "VisualizationComponent",
  components: {GlobalTimeline},
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    moduleGraphStore.getGlobalData();

    return {moduleGraphStore};
  }
});
</script>

<template>
  <div class="container-fluid">
    <global-timeline />
  </div>
</template>

<style scoped></style>
