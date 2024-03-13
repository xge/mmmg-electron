<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {computed, ref, onMounted} from "vue";
  import FullscreenSpinner from "../FullscreenSpinner.vue";
  import AnnotationEditor from "./AnnotationEditor.vue";
  import CallPanel from "./CallPanel.vue";
  import DrawFlow from "./DrawFlow.vue";
  import EventLogPanel from "./EventLogPanel.vue";
  import GlobalTimeline from "./GlobalTimeline.vue";
  import ParamDiffPanel from "./ParamDiffPanel.vue";
  import TrackExplorer from "./TrackExplorer.vue";
  import DataDirectory from "./chooser/DataDirectory.vue";
  import Session from "./chooser/Session.vue";
  import Frame from "./picker/Frame.vue";
  import FrameBudget from "./picker/FrameBudget.vue";
  import ScreenshotComponent from "./ScreenshotComponent.vue";

  const moduleGraphStore = useModuleGraphStore();

  const calls = computed(() => moduleGraphStore.selectedCalls);
  const loading = computed(() => moduleGraphStore.loading);
  const paramDiffs = computed(() => moduleGraphStore.selectedParamDiffs);
  const scrollTo = ref<number>();

  function handleKey(ev: KeyboardEvent): void {
    if (loading.value) {
      return;
    }

    console.debug(ev.key);
    const key = ev.key;
    if (!["ArrowLeft", "ArrowRight"].includes(key)) {
      return;
    }

    moduleGraphStore.clearQueue();
    const currentFrame =
      moduleGraphStore.picking === "FIRST" ? moduleGraphStore.currentFrame : moduleGraphStore.secondFrame;
    const maxFrame = Math.max(...moduleGraphStore.globalData.frametime.map(ft => ft.frame));
    const nextFrame = key === "ArrowLeft" ? Math.max(1, currentFrame - 1) : Math.min(maxFrame, currentFrame + 1);
    moduleGraphStore.loadFrame(nextFrame, moduleGraphStore.picking);
  }

  function handleScrollTo(frame: number): void {
    scrollTo.value = frame;
  }

  onMounted(() => {
    moduleGraphStore.getGlobalData();
    moduleGraphStore.loadFrame(1);
    window.addEventListener("keydown", handleKey);
  });
</script>

<template>
  <fullscreen-spinner :show="loading" />
  <div id="app-container">
    <div id="GlobalTimeline">
      <div class="d-flex flex-row gap-1 h-100">
        <div class="p-3">
          <p class="ControlHeader">Data Directory</p>
          <DataDirectory />

          <p class="ControlHeader">Session</p>
          <Session />

          <p class="ControlHeader">Global Timeline</p>
          <Frame @scroll-to="handleScrollTo($event)" />
          <FrameBudget />
        </div>
        <GlobalTimeline :scroll-to="scrollTo" />
        <div class="ControlsContainer">
          <ScreenshotComponent />
        </div>
      </div>
    </div>
    <draw-flow />
  </div>
  <event-log-panel />
  <annotation-editor />
  <track-explorer />
  <CallPanel v-for="call in calls" :key="call" :parent="call" />
  <ParamDiffPanel v-for="paramDiff in paramDiffs" :key="paramDiff" :module-name="paramDiff" />
</template>

<style scoped>
  #app-container {
    display: flex;
    flex-direction: column;
    height: 100vh;
    width: 100vw;
  }
  #GlobalTimeline {
    height: 450px;
    flex: 0 0 450px;
    width: 100%;
    border-bottom: 2px solid var(--bs-secondary);
    background-color: var(--bs-dark);
  }

  .ControlsContainer {
    flex: 0 0 640px;
    color: white;
    background-color: #000020;
    border-left: 2px solid var(--bs-secondary);
    overflow: hidden;
  }

  .ControlHeader {
    font-variant: small-caps;
    margin-bottom: 0.5rem;
  }
</style>
