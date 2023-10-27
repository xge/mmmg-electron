<script lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {defineComponent} from "vue";
  import JsPanel from "./JsPanel.vue";

  import type {EChartsOption} from "echarts/types/dist/shared";
  import VChart, {THEME_KEY} from "vue-echarts";

  export default defineComponent({
    components: {JsPanel, VChart},
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    provide: {
      [THEME_KEY.toString()]: "purple-passion"
    },
    data: () => ({
      dataset: {} as {cpu: number[][]; gpu: number[][]},
      option: {} as EChartsOption,
      trackName: "",
      updates: {}
    }),
    computed: {
      annotations: {
        get() {
          return this.moduleGraphStore.annotations;
        },
        set(value) {
          this.moduleGraphStore.setAnnotations(value);
        }
      },
      panelDefaultOptions() {
        return this.moduleGraphStore.panelDefaultOptions;
      },
      panelOptions() {
        return {
          config: this.panelDefaultOptions,
          contentSize: "1400 600",
          headerTitle: "Track Explorer",
          // setStatus: "minimized",
          headerControls: {
            smallify: "remove",
            maximize: "remove",
            close: "remove"
          }
        };
      },
      track() {
        return this.annotations.tracks.find(t => t.name === this.trackName)!;
      },
      tracks() {
        return this.annotations.tracks;
      },
      trackNames() {
        return this.tracks.map(t => t.name);
      }
    },
    methods: {
      transformDataset() {
        const cpu: number[][] = [];
        const gpu: number[][] = [];
        this.track.ranges.forEach(r => {
          const d = this.moduleGraphStore.getFramesByRange(r);
          cpu.push(d.frametime.map(ft => ft.total_time / 1000000));
          gpu.push(d.frametime_gl.map(ft => ft.total_time / 1000000));
        });
        this.dataset = {cpu: cpu, gpu: gpu};
      },
      setOption() {
        this.option = {
          dataset: [
            {
              id: "CPU",
              source: this.dataset.cpu
            },
            {
              id: "GPU",
              source: this.dataset.gpu
            },
            {
              id: "CPU-boxplot",
              fromDatasetId: "CPU",
              transform: {type: "boxplot"}
            },
            {
              id: "GPU-boxplot",
              fromDatasetId: "GPU",
              transform: {type: "boxplot"}
            }
          ],
          legend: {
            top: "10%"
          },
          tooltip: {
            trigger: "item",
            axisPointer: {
              type: "shadow"
            }
          },
          grid: {
            left: "10%",
            top: "20%",
            right: "10%",
            bottom: "15%"
          },
          xAxis: {
            type: "category",
            axisLabel: {
              formatter: (value, index) => this.track.ranges.map(r => r.label)[value]
            },
            boundaryGap: true,
            nameGap: 30,
            splitArea: {
              show: true
            },
            splitLine: {
              show: false
            }
          },
          yAxis: {
            type: "value",
            name: "Value",
            splitArea: {
              show: false
            }
          },
          dataZoom: [
            {
              type: "inside",
              start: 0,
              end: 20
            },
            {
              show: true,
              type: "slider",
              top: "90%",
              xAxisIndex: [0],
              start: 0,
              end: 20
            }
          ],
          series: [
            {
              name: "CPU",
              type: "boxplot",
              datasetId: "CPU-boxplot"
            },
            {
              name: "GPU",
              type: "boxplot",
              datasetId: "GPU-boxplot"
            }
          ]
        };
      }
    },
    watch: {
      dataset() {},
      trackName() {
        this.transformDataset();
        this.setOption();
      }
    }
  });
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions">
    <header>
      <select name="" id="" v-model="trackName">
        <option :value="t" v-for="t in trackNames" :key="t">{{ t }}</option>
      </select>
    </header>
    <main>
      <v-chart v-if="trackName.length > 0" :option="option" autoresize />
    </main>
  </JsPanel>
</template>

<style lang="scss" scoped>
  header {
    height: 2rem;
  }
  main {
    width: 1400px;
    height: 500px;
  }
</style>
