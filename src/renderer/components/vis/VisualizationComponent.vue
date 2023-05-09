<script lang="ts">
import {defineComponent} from "vue";
import GlobalTimeline from "./GlobalTimeline.vue";

export default defineComponent({
  name: "VisualizationComponent",
  components: {GlobalTimeline}
});
</script>

<template>
  <div class="container-fluid">
    <global-timeline />
  </div>
</template>

<style scoped></style>
