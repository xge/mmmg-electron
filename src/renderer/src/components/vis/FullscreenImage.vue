<script lang="ts">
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
      first: "-1",
      second: "-1",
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
      q.add(() => window.api.getImg(this.currentFrame, true), {priority: 1}).then(result => (this.first = result!));
      if (this.secondFrame > -1) {
        q.add(() => window.api.getImg(this.secondFrame, true), {priority: 1}).then(result => (this.second = result!));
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
      <img v-if="second === '-1'" :src="first" />
      <div v-if="second !== '-1'" class="comp">
        <ImgComparisonSlider hover="hover">
          <img slot="first" :src="first" />
          <img slot="second" :src="second" />
        </ImgComparisonSlider>
        <div class="event first">Event {{ moduleGraphStore.currentEvent.frame }}</div>
        <div class="event second">Event {{ moduleGraphStore.secondEvent.frame }}</div>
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
