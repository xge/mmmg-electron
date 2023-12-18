<script lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {defineComponent} from "vue";
  import JsPanel from "./JsPanel.vue";

  import type {EChartsOption} from "echarts";
  import VChart, {THEME_KEY} from "vue-echarts";

  export default defineComponent({
    components: {JsPanel, VChart},
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    provide: {
      [THEME_KEY.toString()]: "megamol"
    },
    data: () => ({
      dataset: [] as (string | number)[][],
      filterBy: "",
      option: {} as EChartsOption,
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
          setStatus: "minimized",
          headerControls: {
            smallify: "remove",
            maximize: "remove",
            close: "remove"
          },
          resizeit: false
        };
      },
      track() {
        return this.annotations.tracks.find(t => t.name === this.trackName)!;
      },
      tracks() {
        return this.annotations.tracks;
      },
      trackName: {
        get() {
          return this.moduleGraphStore.trackName;
        },
        set(value) {
          this.moduleGraphStore.trackName = value;
        }
      },
      trackNames() {
        return this.tracks.map(t => t.name);
      },
      trackLabel() {
        return this.moduleGraphStore.trackLabel;
      }
    },
    methods: {
      transformDataset() {
        const ft = this.moduleGraphStore.globalData.frametime.map(f => f.total_time / 1000000);
        const ftgl = this.moduleGraphStore.globalData.frametime_gl.map(f => f.total_time / 1000000);
        console.assert(ft.length === ftgl.length);

        const dataset: (string | number)[][] = [];
        dataset.push(["label", "api", "frametime"]);
        this.track.ranges.forEach(r => {
          for (let i = r.start; i <= r.end; i++) {
            dataset.push([r.label, "CPU", ft[i]]);
            dataset.push([r.label, "GPU", ftgl[i]]);
          }
        });
        this.dataset = dataset;
      },
      async setOption() {
        const re = this.filterBy.length > 0 ? new RegExp(this.filterBy) : new RegExp(".*");
        const opt = {
          dataset: [
            {
              id: "dataset",
              source: this.dataset
            },
            {
              id: "CPU-boxplot",
              fromDatasetId: "dataset",
              transform: [
                {
                  type: "filter",
                  config: {
                    and: [
                      {dimension: "api", "=": "CPU"},
                      {dimension: "label", reg: re}
                    ]
                  }
                },
                {
                  type: "ecSimpleTransform:aggregate",
                  config: {
                    groupBy: "label",
                    resultDimensions: [
                      {name: "min", from: "frametime", method: "min"},
                      {name: "Q1", from: "frametime", method: "Q1"},
                      {name: "median", from: "frametime", method: "median"},
                      {name: "Q3", from: "frametime", method: "Q3"},
                      {name: "max", from: "frametime", method: "max"},
                      {name: "label", from: "label"}
                    ]
                  }
                }
              ]
            },
            {
              id: "GPU-boxplot",
              fromDatasetId: "dataset",
              transform: [
                {
                  type: "filter",
                  config: {
                    and: [
                      {dimension: "api", "=": "GPU"},
                      {dimension: "label", reg: re}
                    ]
                  }
                },
                {
                  type: "ecSimpleTransform:aggregate",
                  config: {
                    groupBy: "label",
                    resultDimensions: [
                      {name: "min", from: "frametime", method: "min"},
                      {name: "Q1", from: "frametime", method: "Q1"},
                      {name: "median", from: "frametime", method: "median"},
                      {name: "Q3", from: "frametime", method: "Q3"},
                      {name: "max", from: "frametime", method: "max"},
                      {name: "label", from: "label"}
                    ]
                  }
                }
              ]
            }
          ],
          legend: {},
          tooltip: {
            trigger: "item",
            axisPointer: {
              type: "shadow"
            },
            // @ts-expect-error I don't care!
            valueFormatter: v => (Number.isFinite(v) ? `${parseFloat(v).toFixed(2)} ms` : "")
          },
          xAxis: {
            type: "category",
            boundaryGap: true,
            nameGap: 30,
            splitLine: {
              show: false
            },
            splitArea: {
              show: true,
              areaStyle: {
                color: ["rgba(1.0, 1.0, 1.0, 0.1)", "rgba(1.0, 1.0, 1.0, 0.2)"]
              }
            }
          },
          yAxis: {
            type: "value"
          },
          dataZoom: [
            {
              type: "inside"
            },
            {
              show: true,
              type: "slider",
              top: "90%",
              xAxisIndex: [0]
            },
            {
              type: "slider",
              filterMode: "none",
              right: "7%",
              top: "10%",
              yAxisIndex: [0],
              orient: "vertical"
            }
          ],
          series: [
            {
              name: "CPU",
              type: "boxplot",
              datasetId: "CPU-boxplot",
              encode: {
                y: ["min", "Q1", "median", "Q3", "max"],
                x: "label",
                itemName: ["label"],
                tooltip: ["min", "Q1", "median", "Q3", "max"]
              },
              itemStyle: {
                color: "rgba(40, 84, 140, 0.4)",
                borderColor: "rgba(40, 84, 140, 1.0)"
              }
            },
            {
              name: "GPU",
              type: "boxplot",
              datasetId: "GPU-boxplot",
              encode: {
                y: ["min", "Q1", "median", "Q3", "max"],
                x: "label",
                itemName: ["label"],
                tooltip: ["min", "Q1", "median", "Q3", "max"]
              },
              itemStyle: {
                color: "rgba(27, 158, 119, 0.4)",
                borderColor: "rgba(27, 158, 119, 1.0)"
              }
            }
          ]
        } as EChartsOption;
        this.option = opt;

        if (this.trackLabel.length > 0) {
          await this.$nextTick();
          this.zoomTo(this.trackLabel);
        }
      },
      zoomTo(label: string): void {
        const idx = this.track.ranges.map(r => r.label).indexOf(label);
        const vc = this.$refs.vcTrackExplorer as typeof VChart;
        vc.dispatchAction({
          type: "dataZoom",
          dataZoomIndex: 0,
          startValue: idx,
          endValue: idx
        });
      }
    },
    watch: {
      filterBy() {
        this.setOption();
      },
      trackName() {
        this.transformDataset();
        this.setOption();
      },
      trackLabel() {
        this.zoomTo(this.trackLabel);
      }
    }
  });
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions">
    <div class="container-fluid">
      <div class="row header">
        <label for="trackNameSelect" class="col-sm-2 col-form-label">Choose Track</label>
        <div class="col-sm-10 p-1">
          <select name="trackNameSelect" id="trackNameSelect" v-model="trackName" class="form-select">
            <option :value="t" v-for="t in trackNames" :key="t">{{ t }}</option>
          </select>
        </div>
      </div>
      <div class="row header">
        <label for="trackFilterInput" class="col-sm-2 col-form-label">Filter</label>
        <div class="col-sm-10 p-1">
          <input
            type="text"
            name="trackFilterInput"
            id="trackFilterInput"
            class="form-control"
            v-model.lazy="filterBy"
          />
        </div>
      </div>
      <div class="row chart">
        <div v-if="trackName.length > 0">
          <!-- @vue-expect-error Problem with `option` in ECharts typing. -->
          <v-chart :option="option" autoresize ref="vcTrackExplorer" />
        </div>
      </div>
    </div>
  </JsPanel>
</template>

<style lang="scss" scoped>
  .header {
    height: 43px;
  }

  .chart {
    // width: 100%;
    height: calc(600px - 2 * 43px);
    background-color: #222529;
  }
</style>
