<script lang="ts">
  import {Tooltip} from "bootstrap";
  import MEGAMOL_THEME from "@renderer/MegaMol.echarts.json";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {BarChart} from "echarts/charts";
  import {
    DataZoomComponent,
    GridComponent,
    LegendComponent,
    MarkLineComponent,
    TitleComponent,
    TooltipComponent,
    VisualMapComponent
  } from "echarts/components";
  import type {ECElementEvent} from "echarts/core";
  import {registerTheme, use} from "echarts/core";
  import {CanvasRenderer} from "echarts/renderers";
  import type {EChartsOption, LineSeriesOption, BarSeriesOption} from "echarts/types/dist/shared";
  import {defineComponent} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import ScreenshotComponent from "./ScreenshotComponent.vue";
  import type {CallApiType, GlobalResultRow} from "@types";

  type Slot = "FIRST" | "SECOND";

  const COLOR_CPU = "#eee";
  const COLOR_GPU = "#aaa";

  const tooltipFormatter = (params): string => {
    let message = "";
    message += `<strong>Frame ${params[0].axisValueLabel}</strong>`;
    params.forEach(param => {
      message += `<br/>${param.marker}${param.seriesName}: <strong>${(param.value / 1000000).toFixed(2)}</strong> ms`;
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

  use([
    CanvasRenderer,
    BarChart,
    TitleComponent,
    TooltipComponent,
    LegendComponent,
    GridComponent,
    DataZoomComponent,
    MarkLineComponent,
    VisualMapComponent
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
      chartMode: "Bar",
      chartModes: ["Bar", "Line"],
      option: {} as EChartsOption,
      picking: "FIRST" as Slot,
      updateOptions: {},
      targetTime: "None",
      targetTimes: ["None", 8.33 * 1000000, 16.67 * 1000000, 33.33 * 1000000, 100 * 1000000]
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
      globalData() {
        return this.moduleGraphStore.globalData;
      },
      globalMaxVal() {
        return this.moduleGraphStore.globalMaxVal;
      },
      events() {
        return this.moduleGraphStore.events;
      },
      chartDataFrameTime() {
        type TimelineDataType = [number, number];
        const timelineData: TimelineDataType[] = this.moduleGraphStore.globalData.frametime.map(ft => [
          ft.frame,
          ft.total_time
        ]);
        return timelineData;
      },
      chartDataFrameTimeGL() {
        type TimelineDataType = [number, number];
        const timelineData: TimelineDataType[] = this.moduleGraphStore.globalData.frametime_gl.map(ft => [
          ft.frame,
          ft.total_time
        ]);
        return timelineData;
      },
      chartDataEvents() {
        type EventDataType = [number, number];
        const eventsData: EventDataType[] = this.moduleGraphStore.events.map(ev => [ev.frame, this.globalMaxVal]);
        return eventsData;
      },
      seriesCPUBar(): BarSeriesOption {
        return {
          name: "FrameTime",
          type: "bar",
          barGap: "0%",
          barCategoryGap: "10%",
          large: true,
          largeThreshold: 100,
          progressive: 1000,
          progressiveThreshold: 400,
          sampling: "max",
          data: this.chartDataFrameTime.map(v => v[1]),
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
          type: "line",
          sampling: "lttb",
          symbol: "circle",
          symbolSize: 8,
          data: this.chartDataFrameTime.map(v => v[1]),
          lineStyle: {
            color: COLOR_CPU,
            width: 4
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
        const markLines = this.chartDataEvents.map(ev => ({
          xAxis: ev[0],
          name: "Event"
        }));

        return {
          name: "FrameTimeGL",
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
          data: this.chartDataFrameTimeGL.map(v => v[1]),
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
        const markLines = this.chartDataEvents.map(ev => ({
          xAxis: ev[0],
          name: "Event"
        }));
        return {
          name: "FrameTimeGL",
          type: "line",
          sampling: "lttb",
          symbol: "circle",
          symbolSize: 8,
          lineStyle: {
            color: COLOR_GPU,
            width: 4
          },
          itemStyle: {
            color: "#aaa"
          },
          emphasis: {
            disabled: false,
            focus: "series"
          },
          data: this.chartDataFrameTimeGL.map(v => v[1]),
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
      }
    },
    watch: {
      async chartMode() {
        this.initChart();

        await this.$nextTick();
        this.updateYAxis();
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
      }
    },
    mounted() {
      document.querySelectorAll("#smartFilteringTooltip").forEach(el => new Tooltip(el));
    },
    methods: {
      initChart(): void {
        const date = this.chartDataFrameTime.map(v => v[0]);
        const series =
          this.chartMode === "Bar" ? [this.seriesCPUBar, this.seriesGPUBar] : [this.seriesCPULine, this.seriesGPULine];

        this.option = {
          grid: {
            left: 100,
            right: 5,
            top: 17
          },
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
          xAxis: {
            type: "category",
            data: date
          },
          yAxis: {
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
          dataZoom: [
            {
              type: "inside",
              rangeMode: ["value", "value"]
            },
            {
              type: "slider",
              rangeMode: ["value", "value"]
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
        series.push({
          markLine: {
            symbol: "none",
            animation: false,
            lineStyle: {
              color: "white",
              type: "solid",
              width: 4
            },
            data: [
              {
                xAxis: this.currentFrame
              }
            ],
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
        console.debug(series);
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
    height: 360px;
    flex: 0 0 360px;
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
