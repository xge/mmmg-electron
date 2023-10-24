<script lang="ts">
  import MEGAMOL_THEME from "@renderer/MegaMol.echarts.json";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {BarChart} from "echarts/charts";
  import {
    DataZoomComponent,
    GridComponent,
    LegendComponent,
    MarkLineComponent,
    TitleComponent,
    TooltipComponent
  } from "echarts/components";
  import type {ECElementEvent} from "echarts/core";
  import {registerTheme, use} from "echarts/core";
  import {CanvasRenderer} from "echarts/renderers";
  import type {
    EChartsOption,
    LineSeriesOption,
    BarSeriesOption,
    MarkLineOption,
    CustomSeriesOption,
    SeriesOption
  } from "echarts/types/dist/shared";
  import {defineComponent} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import ScreenshotComponent from "./ScreenshotComponent.vue";
  import type {CallApiType} from "@types";
  import * as echarts from "echarts";

  type Slot = "FIRST" | "SECOND";

  const COLOR_CPU = "#eee";
  const COLOR_GPU = "#aaa";

  const tooltipFormatter = (params): string => {
    let message = "";
    message += `<strong>Frame ${params[0].axisValueLabel}</strong>`;
    params.forEach(param => {
      message += `<br/>${param.marker}${param.seriesName}: <strong>${(
        param.value[param.seriesIndex + 1] / 1000000
      ).toFixed(2)}</strong> ms`;
    });
    return message;
  };

  const valueFormatter = (value: number, target: string, API: CallApiType): number | object => {
    if (target === "None") {
      return value;
    }

    const targetf = parseFloat(target);

    const colors = {
      CPU: {
        default: COLOR_CPU,
        high: "rgb(250, 211, 190)",
        higher: "rgb(127, 8, 35)",
        highest: "rgb(103, 0, 31)"
      },
      OpenGL: {
        default: COLOR_GPU,
        high: "rgb(220, 181, 160)",
        higher: "rgb(97, 0, 5)",
        highest: "rgb(73, 0, 1)"
      }
    };

    if (value >= targetf && value < targetf * 2) {
      return {
        value: value,
        itemStyle: {
          color: colors[API].high
        }
      };
    } else if (value >= targetf * 2 && value < targetf * 3) {
      return {
        value: value,
        itemStyle: {
          color: colors[API].higher
        }
      };
    } else if (value > targetf * 3) {
      return {
        value: value,
        itemStyle: {
          color: colors[API].highest
        }
      };
    } else {
      return {
        value: value,
        itemStyle: {
          color: colors[API].default
        }
      };
    }
  };

  function renderTrackItem(
    params: echarts.CustomSeriesRenderItemParams,
    api: echarts.CustomSeriesRenderItemAPI
  ): echarts.CustomSeriesRenderItemReturn {
    const categoryIndex = api.value("track");
    const start = api.coord([api.value("start"), categoryIndex]);
    const end = api.coord([api.value("end"), categoryIndex]);
    const height = api.size!([0, 1])[1] * 0.6;
    const rectShape = echarts.graphic.clipRectByRect(
      {
        x: start[0],
        y: start[1] - height / 2,
        width: end[0] - start[0],
        height: height
      },
      {
        x: params.coordSys.x,
        y: params.coordSys.y,
        width: params.coordSys.width,
        height: params.coordSys.height
      }
    );
    return (
      rectShape &&
      ({
        type: "rect",
        transition: ["shape"],
        shape: rectShape,
        style: {
          fill: api.value("color")
        },
        textConfig: {
          position: "insideLeft"
        },
        textContent: {
          style: {
            fill: "#ffffff",
            text: api.value("label"),
            fontFamily: "system-ui",
            overflow: "truncate",
            ellipsis: "..",
            width: end[0] - start[0],
            truncateMinChar: 1
          }
        }
      } as echarts.CustomSeriesRenderItemReturn)
    );
  }

  use([
    CanvasRenderer,
    BarChart,
    TitleComponent,
    TooltipComponent,
    LegendComponent,
    GridComponent,
    DataZoomComponent,
    MarkLineComponent
  ]);

  registerTheme("megamol", MEGAMOL_THEME);

  export default defineComponent({
    name: "GlobalTimeline",
    components: {
      ScreenshotComponent,
      VChart
    },
    provide: {
      [THEME_KEY.toString()]: "megamol"
    },
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      chartMode: "Line",
      chartModes: ["Bar", "Line"],
      option: {} as EChartsOption,
      picking: "FIRST" as Slot,
      updateOptions: {},
      targetTime: "None",
      targetTimes: ["None", 8.33 * 1000000, 16.67 * 1000000, 33.33 * 1000000, 100 * 1000000],
      showMinMax: false
    }),
    computed: {
      currentEvent() {
        return this.moduleGraphStore.currentEvent;
      },
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
      },
      datadir() {
        return this.moduleGraphStore.datadir;
      },
      secondFrame() {
        return this.moduleGraphStore.secondFrame;
      },
      frames() {
        return Array.from(new Set(this.globalData.frametime.map(f => f.frame)));
      },
      globalData() {
        return this.moduleGraphStore.globalData;
      },
      globalMaxVal() {
        return this.moduleGraphStore.globalMaxVal;
      },
      events() {
        return this.moduleGraphStore.events;
      },
      eventsDataset() {
        const dataset = [] as (string | number)[][];
        dataset.push(["frame", "value"]);
        this.moduleGraphStore.events.forEach(e => dataset.push([e.frame, this.globalMaxVal]));
        return dataset;
      },
      frametimesDataset() {
        const dataset = [] as (string | number)[][];
        dataset.push(["frame", "frametime", "frametimegl"]);
        this.moduleGraphStore.globalData.frametime.forEach(ft => dataset.push([ft.frame, ft.total_time]));
        this.moduleGraphStore.globalData.frametime_gl.forEach((ft, idx) => {
          const i = idx + 1; // to account for manually added header
          if (dataset[i][0] === ft.frame) {
            dataset[i][2] = ft.total_time;
          }
        });
        return dataset;
      },
      // chartDataFrameTime() {
      //   type TimelineDataType = [number, number];
      //   const timelineData: TimelineDataType[] = this.moduleGraphStore.globalData.frametime.map(ft => [
      //     ft.frame,
      //     ft.total_time
      //   ]);
      //   return timelineData;
      // },
      // chartDataFrameTimeGL() {
      //   type TimelineDataType = [number, number];
      //   const timelineData: TimelineDataType[] = this.moduleGraphStore.globalData.frametime_gl.map(ft => [
      //     ft.frame,
      //     ft.total_time
      //   ]);
      //   return timelineData;
      // },
      // chartDataEvents() {
      //   type EventDataType = [number, number];
      //   const eventsData: EventDataType[] = this.moduleGraphStore.events.map(ev => [ev.frame, this.globalMaxVal]);
      //   return eventsData;
      // },
      seriesCPUBar(): BarSeriesOption {
        return {
          name: "FrameTime",
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "bar",
          barGap: "0%",
          barCategoryGap: "10%",
          large: true,
          largeThreshold: 100,
          progressive: 1000,
          progressiveThreshold: 400,
          sampling: "max",
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "frametime"
          },
          itemStyle: {
            color: COLOR_CPU
          },
          emphasis: {
            disabled: false,
            focus: "series"
          }
        };
      },
      seriesCPULine(): LineSeriesOption {
        return {
          name: "FrameTime",
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "lttb",
          symbol: "circle",
          symbolSize: 8,
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "frametime"
          },
          lineStyle: {
            color: COLOR_CPU,
            width: 2
          },
          itemStyle: {
            color: "#eee"
          },
          emphasis: {
            disabled: false,
            focus: "series"
          }
        };
      },
      seriesGPUBar(): BarSeriesOption {
        const markLines = this.events.map(ev => ({
          xAxis: ev.frame,
          name: ev.label
        }));

        return {
          name: "FrameTimeGL",
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "bar",
          barGap: "0%",
          barCategoryGap: "10%",
          large: true,
          largeThreshold: 100,
          progressive: 1000,
          progressiveThreshold: 400,
          sampling: "max",
          itemStyle: {
            color: COLOR_GPU
          },
          emphasis: {
            disabled: false,
            focus: "series"
          },
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "frametimegl"
          },
          markLine: {
            symbol: "diamond",
            data: markLines,
            // animation: false,
            label: {
              show: true,
              formatter: "Event at Frame {c}",
              position: "middle"
            },
            lineStyle: {
              color: "#aaa"
            }
          }
        };
      },
      seriesGPULine(): LineSeriesOption {
        const markLines = this.events.map(ev => ({
          xAxis: ev.frame,
          name: ev.label
        }));
        return {
          name: "FrameTimeGL",
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "lttb",
          symbol: "circle",
          symbolSize: 8,
          lineStyle: {
            color: COLOR_GPU,
            width: 2
          },
          itemStyle: {
            color: "#aaa"
          },
          emphasis: {
            disabled: false,
            focus: "series"
          },
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "frametimegl"
          },
          markLine: {
            symbol: "diamond",
            data: markLines,
            // animation: false,
            label: {
              show: true,
              formatter: "Event at Frame {c}",
              position: "middle"
            },
            lineStyle: {
              color: "#aaa"
            }
          }
        };
      },
      tracks(): string[] {
        return this.moduleGraphStore.annotations.tracks.map(t => t.name);
      }
    },
    watch: {
      async chartMode() {
        this.initChart();

        await this.$nextTick();
        this.updateYAxis();
        this.updateMarker();
      },
      async showMinMax() {
        this.updateMarker();
      },
      currentFrame() {
        this.updateMarker();
      },
      secondFrame() {
        this.updateMarker();
      },
      globalData() {
        this.initChart();
      },
      targetTime() {
        this.updateYAxis();
      },
      tracks() {
        console.log(this.tracks);
      }
    },
    mounted() {},
    methods: {
      initChart(): void {
        const series: (BarSeriesOption | LineSeriesOption | CustomSeriesOption)[] =
          this.chartMode === "Bar" ? [this.seriesCPUBar, this.seriesGPUBar] : [this.seriesCPULine, this.seriesGPULine];

        const trackData: (string | number)[][] = [];
        trackData.push(["track", "start", "end", "duration", "label", "color"]);
        this.moduleGraphStore.annotations.tracks.forEach((track, idx) => {
          track.ranges.forEach(r => {
            trackData.push([idx, r.start, r.end, r.end - r.start, r.label, track.color]);
          });
        });

        series.push({
          type: "custom",
          renderItem: renderTrackItem,
          xAxisIndex: 1,
          yAxisIndex: 1,
          itemStyle: {
            opacity: 0.8
          },
          encode: {
            x: [1, 2],
            y: 0
            // itemName: 4,
            // tooltip: [0, 4]
            // seriesName: 0,
            // itemId: 4,
            // itemGroupId: 0
          },
          datasetId: "tracks"
        } as CustomSeriesOption);

        this.option = {
          textStyle: {
            fontFamily: "system-ui",
            fontSize: 10
          },
          tooltip: {
            trigger: "axis",
            formatter: tooltipFormatter,
            axisPointer: {
              type: "cross"
            },
            position: (pt: [number, number]): (string | number)[] => {
              return [pt[0] + 25, "25%"];
            }
          },
          grid: [
            {top: "7%", height: "50%"},
            {top: "60%", height: "25%"}
          ],
          xAxis: [
            {
              gridIndex: 0,
              min: 0,
              max: this.frames.at(-1)![0],
              type: "value",
              alignTicks: true,
              show: false
            },
            {
              gridIndex: 1,
              min: 0,
              max: this.frames.at(-1)![0],
              type: "value",
              alignTicks: true
            }
          ],
          yAxis: [
            {
              gridIndex: 0,
              type: "value",
              splitNumber: 3,
              axisLabel: {
                formatter: (value: number): string => `${(value / 1000000).toFixed(2)} ms`
              },
              axisPointer: {
                label: {
                  formatter: params => `${((params.value as number) / 1000000).toFixed(2)} ms`
                }
              }
            },
            {
              gridIndex: 1,
              data: this.tracks,
              type: "category"
            }
          ],
          dataZoom: [
            {
              type: "inside",
              rangeMode: ["value", "value"],
              filterMode: "weakFilter",
              xAxisIndex: 0
            },
            {
              type: "slider",
              rangeMode: ["value", "value"],
              filterMode: "weakFilter",
              top: "90%",
              xAxisIndex: "all"
            }
          ],
          dataset: [
            {
              id: "frametimes",
              dimensions: ["frame", "frametime", "frametimegl"],
              source: this.frametimesDataset
            },
            {
              id: "events",
              dimensions: ["frame", "event"],
              source: this.eventsDataset
            },
            {
              id: "tracks",
              source: trackData
            }
          ],
          series: series
        };
      },
      scrollTo(frame: number) {
        const vc = this.$refs.globalTimeline as typeof VChart;
        vc.dispatchAction({
          type: "dataZoom",
          startValue: frame - 90,
          endValue: frame + 90
        });
      },
      selectFrame(params: ECElementEvent): void {
        const frame = params.componentType === "markLine" ? (params.value as number) : params.dataIndex;
        if (this.picking === "FIRST") {
          this.moduleGraphStore.loadFrame(frame);
        } else {
          this.moduleGraphStore.loadDiff(this.currentFrame, frame);
        }
      },
      updateMarker(): void {
        const vc = this.$refs.globalTimeline as typeof VChart;
        const series: BarSeriesOption[] = [];
        const data: MarkLineOption["data"] = [];
        data.push({
          xAxis: this.currentFrame,
          lineStyle: {
            color: "white",
            type: "solid",
            width: 4
          }
        });

        if (this.showMinMax) {
          data.push([
            {
              // Use the same name with starting and ending point
              name: "Minimum to Maximum",
              type: "max",
              symbol: "arrow",
              lineStyle: {
                color: "#84122a",
                type: "solid",
                width: 4
              }
            },
            {
              type: "min"
            }
          ]);
        }

        series.push({
          markLine: {
            symbol: "none",
            animation: false,
            data: data,

            label: {
              show: true
            }
          }
        });
        if (this.secondFrame > -1) {
          series[0].markLine!.data!.push({
            xAxis: this.secondFrame
          });
        }

        vc.setOption({
          series: series,
          dataZoom: vc.getOption().dataZoom
        });
      },
      updateYAxis() {
        const vc = this.$refs.globalTimeline as typeof VChart;
        const option = {
          yAxis: {
            max: this.targetTime === "None" ? "dataMax" : this.targetTime
          },
          series: [],
          dataZoom: vc.getOption().dataZoom
        } as EChartsOption;

        // TODO: rewrite to use dataset/dimensions
        option.series![0] = {
          data: this.chartDataFrameTime.map(v => valueFormatter(v[1], this.targetTime, "CPU"))
        };
        option.series![1] = {
          data: this.chartDataFrameTimeGL.map(v => valueFormatter(v[1], this.targetTime, "OpenGL"))
        };
        vc.setOption(option);
      }
    }
  });
</script>

<template>
  <div id="GlobalTimeline">
    <div id="GlobalTimelineInnerContainer">
      <div id="GlobalTimelineControls">
        <div class="input-group mb-2">
          <input id="datadir" v-model="datadir" class="form-control" name="datadir" type="text" disabled />
          <button
            class="btn btn-outline-secondary"
            type="button"
            data-bs-toggle="modal"
            data-bs-target="#staticBackdrop"
          >
            <i class="bi bi-folder-fill" />
          </button>
        </div>
        <div class="btn-group mb-2">
          <button class="btn btn-primary" type="button">Frame {{ currentFrame }}</button>
          <button class="btn btn-primary" type="button" @click="scrollTo(currentFrame)">
            <i class="bi bi-search" />
          </button>
          <button
            class="btn btn-primary"
            type="button"
            :class="{active: picking === 'FIRST'}"
            @click="picking = 'FIRST'"
          >
            <i class="bi bi-bullseye" />
          </button>
          <button :disabled="secondFrame === -1" class="btn btn-secondary" type="button">
            Frame {{ secondFrame }}
          </button>
          <button :disabled="secondFrame === -1" class="btn btn-secondary" type="button" @click="scrollTo(secondFrame)">
            <i class="bi bi-search" />
          </button>
          <button
            :disabled="currentFrame === -1"
            class="btn btn-secondary"
            type="button"
            :class="{active: picking === 'SECOND'}"
            @click="picking = 'SECOND'"
          >
            <i class="bi bi-bullseye" />
          </button>
        </div>
        <form>
          <div class="form-floating mb-2">
            <select id="targetTimeSelectGlobal" v-model="targetTime" class="form-select">
              <option value="None">None</option>
              <option v-for="t in targetTimes.slice(1)" :key="t" :value="t">
                {{ ((t as number) / 1000000).toFixed(2) }} ms
              </option>
            </select>
            <label for="targetTimeSelectGlobal" class="mr-3">Cut y-Axis at:</label>
          </div>
          <div class="form-floating mb-2">
            <select id="chartModeSelectGlobal" v-model="chartMode" class="form-select">
              <option v-for="m in chartModes" :key="m" :value="m">{{ m }} Chart</option>
            </select>
            <label for="chartModeSelectGlobal" class="mr-3">Display as:</label>
          </div>
          <div class="form-check mb-2">
            <input class="form-check-input" type="checkbox" id="cbShowMinMax" v-model="showMinMax" />
            <label class="form-check-label" for="cbShowMinMax">Highlight Min/Max?</label>
          </div>
        </form>
      </div>
      <v-chart
        ref="globalTimeline"
        :option="option"
        :update-options="updateOptions"
        autoresize
        class="chart"
        @click="selectFrame"
      />
      <div class="ControlsContainer">
        <ScreenshotComponent />
      </div>
    </div>
  </div>
  <div id="staticBackdrop" class="modal fade" data-bs-backdrop="static" data-bs-keyboard="false" tabindex="-1">
    <div class="modal-dialog">
      <div class="modal-content">
        <div class="modal-header">
          <h1 id="staticBackdropLabel" class="modal-title fs-5">Leave {{ datadir }}?</h1>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close" />
        </div>
        <div class="modal-body">
          Changing the data directory clears your current session.
          <br />
          Are you sure?
        </div>
        <div class="modal-footer">
          <router-link v-slot="{navigate}" to="/" custom>
            <button type="button" class="btn btn-success" role="link" data-bs-dismiss="modal" @click="navigate">
              Yes
            </button>
          </router-link>
          <button type="button" class="btn btn-danger" data-bs-dismiss="modal">No</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="scss">
  #GlobalTimelineControls {
    padding: 1em;
  }

  #GlobalTimeline {
    height: 450px;
    flex: 0 0 450px;
    width: 100%;
    border-bottom: 2px solid var(--bs-secondary);
    background-color: var(--bs-dark);
  }

  #GlobalTimelineInnerContainer {
    display: flex;
    flex-direction: row;
    gap: 1em;
    height: 100%;
  }

  .chart {
    flex: 1 0;
  }

  .ControlsContainer {
    flex: 0 0 640px;
    color: white;
    border-left: 2px solid var(--bs-secondary);
    overflow: hidden;
  }
</style>
