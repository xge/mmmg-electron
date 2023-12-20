<script lang="ts">
  import {defineComponent} from "vue";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import GlobalTimeline from "./GlobalTimeline.vue";
  import FullscreenSpinner from "../FullscreenSpinner.vue";
  import CallPanel from "./CallPanel.vue";
  import DrawFlow from "./DrawFlow.vue";
  import EventLogPanel from "./EventLogPanel.vue";
  import ParamDiffPanel from "./ParamDiffPanel.vue";
  import AnnotationEditor from "./AnnotationEditor.vue";
  import TrackExplorer from "./TrackExplorer.vue";

  export default defineComponent({
    name: "VisualizationComponent",
    components: {
      GlobalTimeline,
      FullscreenSpinner,
      DrawFlow,
      EventLogPanel,
      CallPanel,
      ParamDiffPanel,
      AnnotationEditor,
      TrackExplorer
    },
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      moduleGraphStore.getGlobalData();

      return {moduleGraphStore};
    },
    computed: {
      calls() {
        return this.moduleGraphStore.selectedCalls;
      },
      diff() {
        return this.moduleGraphStore.diff;
      },
      loading() {
        return this.moduleGraphStore.loading;
      },
      paramDiffs() {
        return this.moduleGraphStore.selectedParamDiffs;
      }
    },
    methods: {
      handleKey(key: string) {
        if (this.loading) {
          return;
        }
        this.moduleGraphStore.clearQueue();
        const currentFrame = this.moduleGraphStore.currentFrame;
        const maxFrame = Math.max(...this.moduleGraphStore.globalData.frametime.map(ft => ft.frame));
        const nextFrame = key === "left" ? Math.max(0, currentFrame - 1) : Math.min(maxFrame, currentFrame + 1);
        this.moduleGraphStore.loadFrame(nextFrame);
      }
    }
  });
</script>

<template>
  <fullscreen-spinner :show="loading" />
  <div id="app-container" @keyup.left="handleKey('left')" @keyup.right="handleKey('right')">
    <global-timeline />
    <draw-flow />
  </div>
  <event-log-panel />
  <annotation-editor />
  <track-explorer />
  <CallPanel v-for="call in calls" :key="call" :parent="call" />
  <ParamDiffPanel v-for="paramDiff in paramDiffs" :key="paramDiff" :module-name="paramDiff" />
</template>

<style>
  #app-container {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100vw;
  }
</style>
