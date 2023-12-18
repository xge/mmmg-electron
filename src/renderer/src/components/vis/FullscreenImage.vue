<script lang="ts">
  import type {Image} from "@types";
  import {useModuleGraphStore, q} from "@renderer/stores/modulegraph";
  import {ImgComparisonSlider} from "@img-comparison-slider/vue";
  import {defineComponent} from "vue";

  export default defineComponent({
    name: "FullscreenImage",
    components: {
      ImgComparisonSlider
    },
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      first: {} as Image,
      second: {} as Image,
      loading: true
    }),
    computed: {
      show: {
        get() {
          return this.moduleGraphStore.showFullscreenImage;
        },
        set(value) {
          this.moduleGraphStore.showFullscreenImage = value;
        }
      },
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
      },
      secondFrame() {
        return this.moduleGraphStore.secondFrame;
      }
    },
    mounted() {
      q.add(() => window.api.getImg(this.currentFrame, true), {priority: 1}).then(
        result => (this.first = result as Image)
      );
      if (this.secondFrame > -1) {
        q.add(() => window.api.getImg(this.secondFrame, true), {priority: 1}).then(
          result => (this.second = result as Image)
        );
      }
      q.onIdle().then(() => (this.loading = false));
    }
  });
</script>

<template>
  <div id="backdrop">
    <div v-if="loading" class="text-center loading">
      <div class="spinner-border text-primary" role="status">
        <span class="visually-hidden">Loading...</span>
      </div>
    </div>
    <div v-if="!loading" class="image-container">
      <button class="btn btn-secondary btn-zoom-out" type="button" @click="show = false">
        <i class="bi bi-zoom-out" />
      </button>
      <img v-if="Object.keys(second).length === 0" :src="first.b64" />
      <div v-if="Object.keys(second).length > 0" class="comp">
        <ImgComparisonSlider hover="hover">
          <img slot="first" :src="first.b64" />
          <img slot="second" :src="second.b64" />
        </ImgComparisonSlider>
      </div>
      <div class="event first" v-if="Object.keys(first).length > 0">
        Frame {{ currentFrame }}
        <br />
        Event {{ moduleGraphStore.currentEvent.frame }}
        <br />
        Frame ID {{ first.frame }}
        <br />
        Path {{ first.path }}
      </div>
      <div class="event second" v-if="Object.keys(second).length > 0">
        Frame {{ secondFrame }}
        <br />
        Event {{ moduleGraphStore.secondEvent.frame }}
        <br />
        Frame ID {{ second.frame }}
        <br />
        Path {{ second.path }}
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
  img-comparison-slider {
    --divider-width: 9px;
    --divider-color: var(--bs-primary);
    --divider-shadow: 0px 0px 8px var(--bs-secondary);
    --default-handle-opacity: 0;
  }

  #backdrop {
    position: absolute;
    top: 0;
    left: 0;
    width: 100vw;
    height: 100vh;
    z-index: 9999;
    background-color: rgba(33, 37, 41, 0.96);
  }

  .image-container {
    max-width: 1920px;
    margin: 0 auto;
  }
  .text-center {
    width: 100%;
    position: relative;
    height: 100%;
  }

  .spinner-border {
    display: block;
    position: fixed;
    top: calc(50% - (58px / 2));
    right: calc(50% - (58px / 2));
    /* color: red; */
  }
  .btn-zoom-out {
    position: absolute;
    right: 0;
    top: 0;
    z-index: 2;
  }
  .comp {
    overflow: hidden;
    position: relative;
    width: 100%;
    height: 100%;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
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
