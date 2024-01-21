<script setup lang="ts">
  import {computed, onMounted, ref, watch} from "vue";
  import * as d3 from "d3";
  import {Tooltip} from "bootstrap";

  const props = defineProps({
    start: {
      type: Number,
      required: true
    },
    end: {
      type: Number,
      required: true
    },
    value: {
      type: Number,
      required: true
    },
    target: {
      type: Number,
      required: true
    }
  });

  const width = ref(100);
  const container = ref<HTMLDivElement>();
  const barStyle = computed(() => {
    if (props.value > props.target) {
      const widthTotal = Math.min((props.value / max.value) * 100, 100);
      const left = 50;
      const color = getBlue(widthTotal);
      return `left: ${left}%; width: ${widthTotal - 50}%; background-color: ${color}`;
    } else {
      const widthTotal = (props.value / max.value) * 100;
      const left = (props.value / max.value) * 100;
      const color = getBlue(widthTotal);
      return `left: ${left}%; width: ${50 - widthTotal}%; background-color: ${color}`;
    }
  });
  const markerStyle = computed(() => {
    const left = Math.floor(width.value / 2);
    return `left: ${left}px`;
  });
  const max = computed(() => props.target * 2);

  onMounted(() => {
    width.value = container.value!.offsetWidth;
    const el = container.value!.querySelector<HTMLDivElement>('div.bar[data-bs-toggle="tooltip"]')!;
    new Tooltip(el);
  });

  function getBlue(value: number): string {
    const s = d3.scaleDiverging(d3.interpolateRdBu).domain([100, 50, 0]);
    return s(value);
  }

  watch(
    () => props.value,
    () => {
      const el = container.value!.querySelector<HTMLDivElement>('div.bar[data-bs-toggle="tooltip"]')!;
      Tooltip.getInstance(el)!.setContent({
        ".tooltip-inner": `[${props.start}, ${props.end}]: ${(props.value / 1000000).toFixed(2)} ms`
      });
    }
  );
</script>

<template>
  <div ref="container" class="bar-container">
    <div
      class="bar"
      :style="barStyle"
      data-bs-toggle="tooltip"
      :data-bs-title="`[${start}, ${end}]: ${(value / 1000000).toFixed(2)} ms`"
    />
    <div class="marker" :style="markerStyle" />
  </div>
</template>

<style lang="scss">
  .bar-container {
    position: relative;
    background-color: var(--bs-dark);
    height: 1rem;
    width: 100%;
  }
  .bar {
    background-color: fuchsia;
    position: absolute;
    top: 0px;
    z-index: 1;
    height: 100%;
  }
  .marker {
    width: 2px;
    height: 100%;
    background-color: white;
    position: absolute;
    top: 0px;
    z-index: 2;
  }
</style>
