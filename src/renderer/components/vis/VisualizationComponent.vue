<script lang="ts">
import {defineComponent} from "vue";
import {useModuleGraphStore} from "../../stores/modulegraph";
import GlobalTimeline from "./GlobalTimeline.vue";
import FullscreenSpinner from "../FullscreenSpinner.vue";
import DrawFlow from "./DrawFlow.vue";
import ScreenshotPanel from "./ScreenshotPanel.vue";

export default defineComponent({
  name: "VisualizationComponent",
  components: {GlobalTimeline, FullscreenSpinner, DrawFlow, ScreenshotPanel},
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    moduleGraphStore.getGlobalData();

    return {moduleGraphStore};
  },
  computed: {
    loading() {
      return this.moduleGraphStore.loading;
    }
  },
  methods: {
    handleKey(key: string) {
      this.moduleGraphStore.clearQueue();
      const currentFrame = this.moduleGraphStore.currentFrame;
      const nextFrame = key === "left" ? currentFrame - 1 : currentFrame + 1;
      this.moduleGraphStore.loadFrame(nextFrame);
    }
  }
});
</script>

<template>
  <fullscreen-spinner :show="loading" />
  <div id="app-container" class="container-fluid">
    <global-timeline />
    <draw-flow />
  </div>
  <screenshot-panel />
</template>

<style scoped>
#app-container {
  display: flex;
  flex-direction: column;
}
</style>
