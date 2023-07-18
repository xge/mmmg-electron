<script lang="ts">
  import {defineComponent} from "vue";
  import {useModuleGraphStore, q} from "@renderer/stores/modulegraph";
  import {ImgComparisonSlider} from "@img-comparison-slider/vue";
  import {interpolateRdBu, scaleSequential} from "d3";
  import FullscreenImage from "./FullscreenImage.vue";

  export default defineComponent({
    name: "ScreenshotPanel",
    components: {
      FullscreenImage,
      ImgComparisonSlider
    },
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      first: "-1",
      second: "-1"
    }),
    computed: {
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
      },
      secondFrame() {
        return this.moduleGraphStore.secondFrame;
      },
      fullscreen: {
        get() {
          return this.moduleGraphStore.showFullscreenImage;
        },
        set(value) {
          this.moduleGraphStore.showFullscreenImage = value;
        }
      }
    },
    watch: {
      currentFrame() {
        if (this.currentFrame === -1) {
          this.first = "-1";
          return;
        }
        q.add(() => window.api.getImg(this.currentFrame), {priority: 1}).then(result => (this.first = result!));
      },
      secondFrame() {
        if (this.secondFrame === -1) {
          this.second = "-1";
          return;
        }
        q.add(() => window.api.getImg(this.secondFrame), {priority: 1}).then(result => (this.second = result!));
      }
    },
    methods: {
      getRed(value: number) {
        const c = scaleSequential(interpolateRdBu);
        return `background-color: ${c(value)}; color: black;`;
      }
    }
  });
</script>
<template>
  <div v-if="second === '-1' && first === '-1'" class="placeholder mt-2">No screenshot selected.</div>
  <img v-if="second === '-1' && first !== '-1'" :src="first" class="img-fluid" />
  <div v-if="second !== '-1'" class="comp">
    <ImgComparisonSlider hover="hover">
      <img slot="first" :src="first" class="img-fluid" />
      <img slot="second" :src="second" class="img-fluid" />
    </ImgComparisonSlider>
    <div class="comp-ssim" :style="getRed(moduleGraphStore.diff.ssim)">
      MS-SSIM: {{ moduleGraphStore.diff.ssim.toFixed(3) }}
    </div>
    <div class="event first">Event {{ moduleGraphStore.currentEvent.frame }}</div>
    <div class="event second">Event {{ moduleGraphStore.secondEvent.frame }}</div>
  </div>
  <button v-if="first !== '-1'" class="btn btn-secondary btn-zoom-in" type="button" @click="fullscreen = true">
    <i class="bi bi-zoom-in" />
  </button>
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

  .comp {
    overflow: hidden;
    position: relative;
    z-index: 1;
    width: 100%;
    height: 100%;
  }

  .comp-ssim {
    padding: 2px;
    color: var(--bs-white);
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
