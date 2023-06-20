<script lang="ts">
  import {LineChart} from "echarts/charts";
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
  import {LineSeriesOption, type EChartsOption} from "echarts/types/dist/shared";
  import {defineComponent} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import MEGAMOL_THEME from "../../megamol.echarts.json";
  import {useModuleGraphStore} from "../../stores/modulegraph";
  import ScreenshotComponent from "./ScreenshotComponent.vue";

  type Slot = "FIRST" | "SECOND";

  const tooltipFormatter = (params): string => {
    let message = "";
    message += `<strong>Frame ${params[0].axisValueLabel}</strong>`;
    params.forEach(param => {
      message += `<br/>${param.marker}${param.seriesName}: <strong>${(param.value / 1000000).toFixed(2)}</strong> ms`;
    });
    return message;
  };

  use([
    CanvasRenderer,
    LineChart,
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
      option: {} as EChartsOption,
      picking: "FIRST" as Slot,
      updateOptions: {}
    }),
    computed: {
      currentEvent() {
        return this.moduleGraphStore.currentEvent;
      },
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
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
      }
    },
    watch: {
      currentFrame() {
        this.updateMarker();
      },
      secondFrame() {
        this.updateMarker();
      },
      globalData() {
        this.initChart();
      }
    },
    methods: {
      initChart(): void {
        const date = this.chartDataFrameTime.map(v => v[0]);
        const markLines = this.chartDataEvents.map(ev => ({
          xAxis: ev[0],
          name: "Event"
        }));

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
              rangeMode: ["value", "value"]
            }
          ],
          series: [
            {
              name: "FrameTime",
              type: "line",
              sampling: "lttb",
              symbol: "circle",
              symbolSize: 8,
              data: this.chartDataFrameTime.map(v => v[1]),
              lineStyle: {
                color: "#eee",
                width: 4
              },
              itemStyle: {
                color: "#eee"
              },
              emphasis: {
                disabled: false,
                focus: "series"
              }
            },
            {
              name: "FrameTimeGL",
              type: "line",
              sampling: "lttb",
              symbol: "circle",
              symbolSize: 8,
              lineStyle: {
                color: "#aaa",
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
            }
          ]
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
        const series: LineSeriesOption[] = [];
        series.push({
          markLine: {
            symbol: "none",
            animation: false,
            lineStyle: {
              color: "#28548c",
              type: "solid",
              width: 4
            },
            data: [
              {
                xAxis: this.currentFrame
              }
            ],
            label: {
              show: false
            }
          }
        });
        if (this.secondFrame > -1) {
          series.push({
            markLine: {
              symbol: "none",
              animation: false,
              lineStyle: {
                color: "#6c757d",
                type: "solid",
                width: 4
              },
              data: [
                {
                  xAxis: this.secondFrame
                }
              ],
              label: {
                show: false
              }
            }
          });
        }
        console.debug(series);
        vc.setOption({
          series: series,
          dataZoom: vc.getOption().dataZoom
        });
      }
    }
  });
</script>

<template>
  <div id="GlobalTimeline">
    <div id="currentFrameMarker" class="btn-group btn-group-sm">
      <button class="btn btn-primary btn-sm" type="button">Frame {{ currentFrame }}</button>
      <button class="btn btn-primary btn-sm" type="button" @click="scrollTo(currentFrame)">
        <i class="bi bi-search"></i>
      </button>
      <button
        class="btn btn-primary btn-sm"
        type="button"
        :class="{active: picking === 'FIRST'}"
        @click="picking = 'FIRST'"
      >
        <i class="bi bi-bullseye"></i>
      </button>
      <button :disabled="secondFrame === -1" class="btn btn-secondary btn-sm" type="button">
        Frame {{ secondFrame }}
      </button>
      <button
        :disabled="secondFrame === -1"
        class="btn btn-secondary btn-sm"
        type="button"
        @click="scrollTo(secondFrame)"
      >
        <i class="bi bi-search"></i>
      </button>
      <button
        :disabled="currentFrame === -1"
        class="btn btn-secondary btn-sm"
        type="button"
        :class="{active: picking === 'SECOND'}"
        @click="picking = 'SECOND'"
      >
        <i class="bi bi-bullseye"></i>
      </button>
    </div>
    <div id="GlobalTimelineInnerContainer">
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
</template>

<style lang="scss">
  #currentFrameMarker {
    position: absolute;
    top: 0;
    left: 0;
    z-index: 666;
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
