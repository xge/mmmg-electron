<script lang="ts">
  import type {ECElementEvent} from "echarts/core";
  import MEGAMOL_THEME from "../../megamol.echarts.json";
  import {useModuleGraphStore} from "../../stores/modulegraph";
  import ScreenshotComponent from "./ScreenshotComponent.vue";
  import {LineChart} from "echarts/charts";
  import {
    DataZoomComponent,
    GridComponent,
    LegendComponent,
    MarkLineComponent,
    TitleComponent,
    TooltipComponent
  } from "echarts/components";
  import {registerTheme, use} from "echarts/core";
  import {CanvasRenderer} from "echarts/renderers";
  import type {EChartsOption} from "echarts/types/dist/shared";
  import {defineComponent} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";

  type OptionDataValue = string | number | Date;

  const tooltipFormatter = (params): string => {
    let message = "";
    message += `<strong>Frame ${params[0].axisValueLabel}</strong>`;
    params.forEach(param => {
      message += `<br/>${param.marker}${param.seriesName}: <strong>${param.value.toFixed(2)}</strong> ms`;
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
      option: {} as EChartsOption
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
        this.updateChart();
      },
      secondFrame() {
        this.updateChart();
      },
      globalData() {
        this.updateChart();
      }
    },
    methods: {
      updateChart: function () {
        const date = this.chartDataFrameTime.map(v => v[0]);
        const markLines = this.chartDataEvents.map(ev => ({
          xAxis: ev[0],
          name: "Event"
        }));

        let dzEnd = Math.max(...date);
        let dzStart = dzEnd - 61;
        let dzCurrent = dzEnd - 31;
        const frameSelected = this.currentFrame !== -1;
        if (frameSelected) {
          dzStart = Math.max(0, this.currentFrame - 30);
          dzEnd = Math.min(dzEnd, this.currentFrame + 30);
          dzCurrent = this.currentFrame;
        }

        const secondFrameSelected = this.secondFrame !== -1;
        if (secondFrameSelected) {
          dzEnd = this.secondFrame;
        }

        this.option = {
          textStyle: {
            fontFamily: "system-ui",
            fontSize: 10
          },
          tooltip: {
            trigger: "axis",
            formatter: tooltipFormatter,
            valueFormatter: (value: OptionDataValue | OptionDataValue[]): string =>
              `${(value as number).toFixed(2)} ms`,
            axisPointer: {
              type: "cross"
            },
            position: (pt: [number, number]): (string | number)[] => {
              return [pt[0] + 10, "25%"];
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
              formatter: (value: number): string => `${value.toFixed(2)} ms`
            }
          },
          dataZoom: [
            {
              type: "inside",
              rangeMode: ["value", "value"],
              startValue: dzStart,
              endValue: dzEnd
            },
            {
              rangeMode: ["value", "value"],
              startValue: dzStart,
              endValue: dzEnd
            }
          ],
          series: [
            {
              name: "FrameTime",
              type: "line",
              sampling: "lttb",
              data: this.chartDataFrameTime.map(v => v[1]),
              lineStyle: {
                color: "#eee",
                width: 4
              },
              itemStyle: {
                color: "#eee"
              },
              markLine: {
                symbol: "none",
                animation: false,
                lineStyle: {
                  color: "white",
                  type: "solid"
                },
                data: [
                  {
                    xAxis: date.indexOf(dzCurrent)
                  }
                ],
                label: {
                  show: false
                }
              }
            },
            {
              name: "FrameTimeGL",
              type: "line",
              sampling: "lttb",
              lineStyle: {
                color: "#888",
                width: 4
              },
              itemStyle: {
                color: "#888"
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
                  color: "#666"
                }
              }
            }
          ]
        };
        // const vc = this.$refs.globalTimeline as EChartsType;
        // vc.dispatchAction({
        //   type: "dataZoom",
        //   startValue: start,
        //   endValue: end
        // });
      },
      selectFrame(params: ECElementEvent): void {
        if (params.componentType === "markLine") {
          this.moduleGraphStore.loadFrame(params.value as number);
        } else {
          this.moduleGraphStore.loadFrame(params.dataIndex);
        }
      }
    }
  });
</script>

<template>
  <div id="GlobalTimeline">
    <div id="GlobalTimelineInnerContainer">
      <v-chart ref="globalTimeline" :option="option" autoresize class="chart" @click="selectFrame" />
      <div class="ControlsContainer">
        <ScreenshotComponent />
      </div>
    </div>
  </div>
</template>

<style lang="scss">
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
