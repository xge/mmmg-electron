<script lang="ts">
import {useModuleGraphStore} from "@/stores/modulegraph";
import {defineComponent} from "vue";
import GlobalTimeline from "@/components/GlobalTimeline.vue";
import ScreenshotPanel from "@/components/ScreenshotPanel.vue";
import DrawFlow from "@/components/DrawFlow.vue";

export default defineComponent({
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    return {moduleGraphStore};
  },
  components: {
    GlobalTimeline,
    ScreenshotPanel,
    DrawFlow
  },
  data: () => ({}),
  computed: {
    calls() {
      return this.moduleGraphStore.history;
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
  <div id="app-component">
    <div id="container" @keyup.left="handleKey('left')" @keyup.right="handleKey('right')">
      <GlobalTimeline />
      <DrawFlow />
    </div>
    <ScreenshotPanel />
    <div id="debug">
      <div class="debug-box primary" v-if="moduleGraphStore.currentFrame > -1">
        F{{ moduleGraphStore.currentFrame }} -> E{{ moduleGraphStore.currentEvent.frame }} : S{{
          moduleGraphStore.currentEvent.screenshot
        }}
      </div>
      <div class="debug-box secondary" v-if="moduleGraphStore.secondFrame > -1">
        F{{ moduleGraphStore.secondFrame }} -> E{{ moduleGraphStore.secondEvent.frame }} : S{{
          moduleGraphStore.secondEvent.screenshot
        }}
      </div>
    </div>
  </div>
</template>

<style lang="scss">
#container {
  height: 100vh;
  display: flex;
  flex-direction: column;
}
#debug {
  position: fixed;
  top: 0;
  left: 0;
  z-index: 3;
  display: flex;
  flex-direction: column;
  .debug-box {
    margin: 2px;
    padding: 2px;
    color: var(--bs-white);
    &.primary {
      background-color: var(--bs-primary);
    }
    &.secondary {
      background-color: var(--bs-secondary);
    }
  }
}
</style>
