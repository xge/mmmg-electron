<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {EChartsOption} from "echarts";
  import type {IJSPanelOptions} from "jspanel4";
  import {computed, defineModel, nextTick, provide, ref, watch} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import JsPanel from "./JsPanel.vue";

  provide(THEME_KEY.toString(), "megamol");

  const moduleGraphStore = useModuleGraphStore();
  const dataset = ref<(string | number)[][]>();
  const filterBy = defineModel<string>();
  const option = ref<EChartsOption>();
  const vc = ref<typeof VChart>();
  const annotations = computed({
    get() {
      return moduleGraphStore.annotations;
    },
    set(value) {
      moduleGraphStore.annotations = value;
    }
  });
  const panelOptions = computed<IJSPanelOptions>(() => ({
    config: moduleGraphStore.panelDefaultOptions,
    contentSize: "1400 600",
    headerTitle: "Track Explorer",
    setStatus: "minimized",
    headerControls: {
      smallify: "remove",
      maximize: "remove",
      close: "remove"
    }
  }));
  const track = computed(() => annotations.value.tracks.find(t => t.name === trackName.value)!);
  const tracks = computed(() => annotations.value.tracks);
  const trackName = computed({
    get() {
      return moduleGraphStore.trackName;
    },
    set(value) {
      moduleGraphStore.trackName = value;
    }
  });
  const trackNames = computed(() => tracks.value.map(t => t.name));
  const trackLabel = computed(() => moduleGraphStore.trackLabel);

  watch(filterBy, setOption);
  watch(trackName, () => {
    transformDataset();
    setOption();
  });
  watch(trackLabel, () => zoomTo(trackLabel.value));

  function transformDataset(): void {
    const ft = moduleGraphStore.globalData.frametime.map(f => f.total_time / 1000000);
    const ftgl = moduleGraphStore.globalData.frametime_gl.map(f => f.total_time / 1000000);
    if (ft.length != ftgl.length) {
      const A = moduleGraphStore.globalData.frametime.map(f => f.frame);
      const B = moduleGraphStore.globalData.frametime_gl.map(f => f.frame);
      const diff = A.filter(x => !B.includes(x));
      console.debug("The following frames are not included in the GPU measurements:", diff);
    }

    const ds: (string | number)[][] = [];
    ds.push(["label", "api", "frametime"]);
    track.value.ranges.forEach(r => {
      for (let i = r.start; i <= r.end; i++) {
        ds.push([r.label, "CPU", ft[i]]);
        ds.push([r.label, "GPU", ftgl[i]]);
      }
    });
    dataset.value = ds;
  }
  async function setOption(): Promise<void> {
    const re = filterBy.value ? new RegExp(filterBy.value!, "gi") : new RegExp(".*");
    const opt = {
      dataset: [
        {
          id: "dataset",
          source: dataset.value
        },
        {
          id: "CPU-boxplot",
          fromDatasetId: "dataset",
          transform: [
            {
              type: "filter",
              config: {
                dimension: "frametime",
                ">": 0,
                parser: "number"
              }
            },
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
                dimension: "frametime",
                ">": 0,
                parser: "number"
              }
            },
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
      grid: [{top: "5%", containLabel: false}],
      toolbox: {
        feature: {
          saveAsImage: {
            name: `track-explorer-${crypto.randomUUID()}`,
            pixelRatio: 2
          }
        }
      },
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
        gridIndex: 0,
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
        type: "value",
        gridIndex: 0
      },
      dataZoom: [
        {
          type: "slider",
          top: "90%",
          xAxisIndex: [0]
        },
        {
          type: "slider",
          filterMode: "none",
          right: "7%",
          // top: "10%",
          yAxisIndex: [0],
          orient: "vertical",
          rangeMode: ["value", "value"],
          labelFormatter: (value: number): string => `${value.toFixed(2)} ms`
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
            color: "rgb(230, 170, 2, 0.4)",
            borderColor: "rgba(230, 170, 2, 1.0)"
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
            color: "rgba(117, 111, 179, 0.4)",
            borderColor: "rgba(117, 111, 179, 1.0)"
          }
        }
      ]
    } as EChartsOption;
    option.value = opt;

    if (trackLabel.value.length > 0 && (filterBy.value === undefined || filterBy.value === "")) {
      await nextTick();
      zoomTo(trackLabel.value);
    }
  }
  function zoomTo(label: string): void {
    const idx = track.value.ranges.map(r => r.label).indexOf(label);
    vc.value!.dispatchAction({
      type: "dataZoom",
      dataZoomIndex: 0,
      startValue: idx,
      endValue: idx
    });
  }
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions">
    <div class="container-fluid">
      <div class="row header">
        <label for="trackNameSelect" class="col-sm-2 col-form-label">Choose Track</label>
        <div class="col-sm-10 p-1">
          <select id="trackNameSelect" v-model="trackName" name="trackNameSelect" class="form-select">
            <option v-for="t in trackNames" :key="t" :value="t">
              {{ t }}
            </option>
          </select>
        </div>
      </div>
      <div class="row header">
        <label for="trackFilterInput" class="col-sm-2 col-form-label">Filter</label>
        <div class="col-sm-10 p-1">
          <input
            id="trackFilterInput"
            v-model.lazy="filterBy"
            type="text"
            name="trackFilterInput"
            class="form-control"
          />
        </div>
      </div>
      <div class="row chart">
        <div v-if="trackName.length > 0">
          <v-chart ref="vc" :option="option" autoresize />
        </div>
      </div>
    </div>
  </JsPanel>
</template>

<style lang="scss" scoped>
  @use "sass:color";

  .header {
    height: 43px;
  }
  .row.header {
    background-color: color.scale(rgb(45, 94, 159), $lightness: -66%);
  }

  .chart {
    // width: 100%;
    height: calc(600px - 2 * 43px);
    background-color: #222529;
  }
</style>
