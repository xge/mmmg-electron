<script lang="ts">
  import {defineComponent} from "vue";
  import {useModuleGraphStore, q} from "../../stores/modulegraph";
  import {ImgComparisonSlider} from "@img-comparison-slider/vue";
  import {interpolateRdBu, scaleSequential} from "d3";

  export default defineComponent({
    name: "ScreenshotPanel",
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    components: {
      ImgComparisonSlider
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
      }
    },
    methods: {
      getRed(value: number) {
        const c = scaleSequential(interpolateRdBu);
        return `background-color: ${c(value)}; color: black;`;
      }
    },
    watch: {
      currentFrame() {
        if (this.currentFrame === -1) {
          this.first = "-1";
          return;
        }
        q.add(() => window.electron.getImg(this.currentFrame), {priority: 1}).then(result => (this.first = result!));
      },
      secondFrame() {
        if (this.secondFrame === -1) {
          this.second = "-1";
          return;
        }
        q.add(() => window.electron.getImg(this.secondFrame), {priority: 1}).then(result => (this.second = result!));
      }
    }
  });
</script>
<template>
  <img v-if="second === '-1' && first !== '-1'" :src="first" class="img-fluid" />
  <div v-if="second !== '-1'" class="comp">
    <ImgComparisonSlider>
      <img :src="first" slot="first" class="img-fluid" />
      <img :src="second" slot="second" class="img-fluid" />
    </ImgComparisonSlider>
    <div class="comp-ssim" :style="getRed(moduleGraphStore.diff.ssim)">
      MS-SSIM: {{ moduleGraphStore.diff.ssim.toFixed(3) }}
    </div>
    <div class="first">Event {{ moduleGraphStore.currentEvent.frame }}</div>
    <div class="second">Event {{ moduleGraphStore.secondEvent.frame }}</div>
  </div>
</template>

<style>
  img-comparison-slider {
    --divider-color: var(--bs-primary);
    --default-handle-color: var(--bs-primary);
    --default-handle-shadow: 0px 0px 5px rgb(255, 255, 255);
    --divider-shadow: 0px 0px 5px rgba(255, 255, 255, 0.5);
  }

  .comp {
    overflow: hidden;
    position: relative;
  }

  .comp-ssim {
    padding: 2px;
    color: var(--bs-white);
    position: absolute;
    left: 0;
    top: 0;
  }

  .first {
    font-size: 10px;
    padding: 2px;
    color: var(--bs-white);
    background: var(--bs-primary);
    position: absolute;
    left: 0;
    bottom: 7px;
  }

  .second {
    font-size: 10px;
    padding: 2px;
    color: var(--bs-white);
    background: var(--bs-primary);
    position: absolute;
    right: 0;
    bottom: 7px;
  }
</style>
