<script setup lang="ts">
  import {ImgComparisonSlider} from "@img-comparison-slider/vue";
  import {q, useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {Image} from "@types";
  import {computed, ref, watch} from "vue";
  import FullscreenImage from "./FullscreenImage.vue";

  const moduleGraphStore = useModuleGraphStore();

  const first = ref<Image>({} as Image);
  const second = ref<Image>({} as Image);
  const currentFrame = computed(() => moduleGraphStore.currentFrame);
  const secondFrame = computed(() => moduleGraphStore.secondFrame);
  const ssimValue = computed(() => moduleGraphStore.diff?.ssim?.toFixed(3));
  const fullscreen = computed({
    get() {
      return moduleGraphStore.showFullscreenImage;
    },
    set(value) {
      moduleGraphStore.showFullscreenImage = value;
    }
  });

  watch(currentFrame, () => {
    if (currentFrame.value === -1) {
      first.value = {} as Image;
      return;
    }
    q.add(() => window.api.getImg(currentFrame.value), {priority: 1}).then(result => (first.value = result!));
  });

  watch(secondFrame, () => {
    if (secondFrame.value === -1) {
      second.value = {} as Image;
      return;
    }
    q.add(() => window.api.getImg(secondFrame.value), {priority: 1}).then(result => (second.value = result!));
  });

  function empty(o: object): boolean {
    return Object.keys(o).length === 0;
  }
</script>
<template>
  <div class="screenshot-panel">
    <div v-if="empty(second) && empty(first)" class="placeholder mt-2">No screenshot selected.</div>
    <img v-if="empty(second) && !empty(first)" :src="first.b64" class="img-fluid" />
    <div v-if="!empty(second)">
      <ImgComparisonSlider hover="hover">
        <img slot="first" :src="first.b64" class="img-fluid" />
        <img slot="second" :src="second.b64" class="img-fluid" />
      </ImgComparisonSlider>
      <div class="comp-ssim">MS-SSIM: {{ ssimValue }}</div>
    </div>
    <button v-if="!empty(first)" class="btn btn-secondary btn-zoom-in" type="button" @click="fullscreen = true">
      <i class="bi bi-zoom-in" />
    </button>
    <div v-if="!empty(first)" class="event first">
      Screenshot for
      <br />
      Frame {{ first.frame }}
    </div>
    <div v-if="!empty(second)" class="event second">
      Screenshot for
      <br />
      Frame {{ second.frame }}
    </div>
  </div>
  <fullscreen-image v-if="fullscreen" :show="fullscreen" />
</template>

<style lang="scss" scoped>
  img-comparison-slider {
    --divider-width: 9px;
    --divider-color: var(--bs-primary);
    --divider-shadow: 0px 0px 8px var(--bs-secondary);
    --default-handle-opacity: 0;
  }

  .placeholder {
    text-align: center;
  }

  .screenshot-panel {
    overflow: hidden;
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
  }

  .comp-ssim {
    padding: 2px;
    color: var(--bs-white);
    background-color: var(--bs-primary);
    position: absolute;
    left: 0;
    top: 0;
  }

  .btn-zoom-in {
    position: absolute;
    right: 0;
    top: 0;
    z-index: 2;
  }

  .event {
    font-size: 10px;
    padding: 2px;
    color: var(--bs-white);
    background: var(--bs-primary);
    position: absolute;
    bottom: 5px;
    &.first {
      left: 0;
      background: var(--bs-primary);
    }

    &.second {
      right: 0;
      background: var(--bs-secondary);
    }
  }
</style>
