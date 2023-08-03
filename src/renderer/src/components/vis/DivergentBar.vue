<script lang="ts">
  import {defineComponent} from "vue";
  import * as d3 from "d3";
  import {Tooltip} from "bootstrap";

  export default defineComponent({
    props: {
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
    },
    data: () => ({
      width: 100
    }),
    computed: {
      barStyle() {
        if (this.value > this.target) {
          const widthTotal = Math.min((this.value / this.max) * 100, 100);
          const left = 50;
          const color = this.getBlue(widthTotal);
          return `left: ${left}%; width: ${widthTotal - 50}%; background-color: ${color}`;
        } else {
          const widthTotal = (this.value / this.max) * 100;
          const left = (this.value / this.max) * 100;
          const color = this.getBlue(widthTotal);
          return `left: ${left}%; width: ${50 - widthTotal}%; background-color: ${color}`;
        }
      },
      markerStyle() {
        const left = Math.floor(this.width / 2);
        return `left: ${left}px`;
      },
      max(): number {
        return this.target * 2;
      }
    },
    mounted() {
      const container = this.$refs.container as HTMLDivElement;
      this.width = container.offsetWidth;
      const el = container.querySelector<HTMLDivElement>('div.bar[data-bs-toggle="tooltip"]')!;
      new Tooltip(el);
    },
    methods: {
      getBlue(value: number): string {
        const s = d3.scaleDiverging(d3.interpolateRdBu).domain([100, 50, 0]);
        return s(value);
      }
    },
    watch: {
      value() {
        const container = this.$refs.container as HTMLDivElement;
        const el = container.querySelector<HTMLDivElement>('div.bar[data-bs-toggle="tooltip"]')!;
        Tooltip.getInstance(el)!.setContent({
          ".tooltip-inner": `[${this.start}, ${this.end}]: ${(this.value / 1000000).toFixed(2)} ms`
        });
      }
    }
  });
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
