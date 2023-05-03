<script lang="ts">
import {defineComponent} from "vue";
import {API_URL, useModuleGraphStore} from "@/stores/modulegraph";
import {ImgComparisonSlider} from "@img-comparison-slider/vue";
import JsPanel from "@/components/JsPanel.vue";
import {interpolateRdBu, scaleSequential} from "d3";
import ky from "ky";

export default defineComponent({
  name: "ScreenshotPanel",
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    return {moduleGraphStore};
  },
  components: {
    ImgComparisonSlider,
    JsPanel
  },
  data: () => ({
    first: "-1",
    second: "-1"
  }),
  computed: {
    currentFrame() {
      return this.moduleGraphStore.currentFrame;
    },
    options() {
      return this.moduleGraphStore.panelDefaultOptions;
    },
    secondFrame() {
      return this.moduleGraphStore.secondFrame;
    },
    screenshotOptions() {
      return {
        config: this.options,
        headerTitle: `Screenshot Panel`,
        position: {
          my: "right-top",
          at: "right-top",
          of: "#drawflow"
        }
      };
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
      ky.get(`${API_URL}/screenshot-number/${this.currentFrame}`)
        .json<number>()
        .then(result => (this.first = `${API_URL}/screenshot/${result}.png`));
    },
    secondFrame() {
      ky.get(`${API_URL}/screenshot-number/${this.secondFrame}`)
        .json<number>()
        .then(result => (this.second = `${API_URL}/screenshot/${result}.png`));
    }
  }
});
</script>
<template>
  <JsPanel :visible="true" :options="screenshotOptions" ref="screenshotPanel">
    <img v-if="second === '-1' && first !== '-1'" :src="first" height="360" width="640" />
    <div v-if="second !== '-1'" class="comp">
      <ImgComparisonSlider>
        <img :src="first" slot="first" height="360" width="640" />
        <img :src="second" slot="second" height="360" width="640" />
      </ImgComparisonSlider>
      <div class="comp-ssim" :style="getRed(moduleGraphStore.diff.ssim)">
        MS-SSIM: {{ moduleGraphStore.diff.ssim.toFixed(3) }}
      </div>
      <div class="first">Event {{ moduleGraphStore.currentEvent.frame }}</div>
      <div class="second">Event {{ moduleGraphStore.secondEvent.frame }}</div>
    </div>
  </JsPanel>
</template>

<style scoped>
img-comparison-slider {
  --divider-color: var(--bs-primary);
  --default-handle-color: var(--bs-primary);
  --default-handle-shadow: 0px 0px 5px rgb(255, 255, 255);
  --divider-shadow: 0px 0px 5px rgba(255, 255, 255, 0.5);
}

.comp {
  width: 640px;
  height: 360px;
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
  bottom: 2px;
}

.second {
  font-size: 10px;
  padding: 2px;
  color: var(--bs-white);
  background: var(--bs-primary);
  position: absolute;
  right: 0;
  bottom: 2px;
}
</style>
