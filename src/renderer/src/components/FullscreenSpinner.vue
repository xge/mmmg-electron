<script lang="ts">
  import {defineComponent} from "vue";

  export default defineComponent({
    name: "FullscreenSpinner",
    props: {show: {required: true, type: Boolean}}
  });
</script>

<template>
  <div v-if="show" id="backdrop">
    <div class="text-center loading">
      <div class="spinner-border text-primary" role="status">
        <span class="visually-hidden">Loading...</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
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

  #backdrop {
    position: absolute;
    top: 0;
    width: 100vw;
    height: 100vh;
    z-index: 9999;
    background-color: rgba(33, 37, 41, 0.96);
  }
</style>
