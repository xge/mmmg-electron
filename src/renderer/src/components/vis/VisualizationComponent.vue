<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {computed} from "vue";
  import FullscreenSpinner from "../FullscreenSpinner.vue";
  import AnnotationEditor from "./AnnotationEditor.vue";
  import CallPanel from "./CallPanel.vue";
  import DrawFlow from "./DrawFlow.vue";
  import EventLogPanel from "./EventLogPanel.vue";
  import GlobalTimeline from "./GlobalTimeline.vue";
  import ParamDiffPanel from "./ParamDiffPanel.vue";
  import TrackExplorer from "./TrackExplorer.vue";

  const moduleGraphStore = useModuleGraphStore();
  moduleGraphStore.getGlobalData();

  const calls = computed(() => {
    return moduleGraphStore.selectedCalls;
  });

  const loading = computed(() => {
    return moduleGraphStore.loading;
  });

  const paramDiffs = computed(() => {
    return moduleGraphStore.selectedParamDiffs;
  });

  function handleKey(key: string): void {
    if (loading.value) {
      return;
    }
    moduleGraphStore.clearQueue();
    const currentFrame = moduleGraphStore.currentFrame;
    const maxFrame = Math.max(...moduleGraphStore.globalData.frametime.map(ft => ft.frame));
    const nextFrame = key === "left" ? Math.max(0, currentFrame - 1) : Math.min(maxFrame, currentFrame + 1);
    moduleGraphStore.loadFrame(nextFrame);
  }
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
