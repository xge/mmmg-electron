<script lang="ts">
import {defineComponent} from "vue";
import {useModuleGraphStore} from "../../stores/modulegraph";
import GlobalTimeline from "./GlobalTimeline.vue";
import FullscreenSpinner from "../FullscreenSpinner.vue";

export default defineComponent({
  name: "VisualizationComponent",
  components: {GlobalTimeline, FullscreenSpinner},
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    moduleGraphStore.getGlobalData();

    return {moduleGraphStore};
  },
  computed: {
    loading() {
      return this.moduleGraphStore.loading;
    }
  }
});
</script>

<template>
  <fullscreen-spinner :show="loading" />
  <div class="container-fluid">
    <global-timeline />
  </div>
</template>

<style scoped></style>
