<script lang="ts">
import MEGAMOL_THEME from "../../megamol2.echarts.json";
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
import "vue-json-pretty/lib/styles.css";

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
  data: () => ({
    option: {} as EChartsOption
  }),
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    return {moduleGraphStore};
  },
  components: {
    ScreenshotComponent,
    VChart
  },
  provide: {
    /* @ts-ignore */
    [THEME_KEY]: "megamol"
  },
  computed: {
    currentEvent() {
      return this.moduleGraphStore.currentEvent;
    },
    currentFrame() {
      return this.moduleGraphStore.currentFrame;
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
      // const timeline = this.moduleGraphStore.globalData.frametime;
      // Object.keys(timeline).forEach(key => timelineData.push([timeline[key].frame, timeline[key].total_time]));
      return timelineData;
    },
    chartDataFrameTimeGL() {
      type TimelineDataType = [number, number];
      const timelineData: TimelineDataType[] = this.moduleGraphStore.globalData.frametime_gl.map(ft => [
        ft.frame,
        ft.total_time
      ]);
      // const timeline = this.moduleGraphStore.globalData.frametime_gl;
      // Object.keys(timeline).forEach(key => timelineData.push([timeline[key].frame, timeline[key].total_time]));
      return timelineData;
    },
    chartDataEvents() {
      type EventDataType = [number, number];
      const eventsData: EventDataType[] = this.moduleGraphStore.events.map(ev => [ev.frame, this.globalMaxVal]);
      // const events = this.moduleGraphStore.events;
      // Object.keys(events).forEach(key => eventsData.push([events[key].frame, this.globalMaxVal]));
      return eventsData;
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

      this.option = {
        textStyle: {
          fontFamily: "system-ui",
          fontSize: 10
        },
        tooltip: {
          trigger: "axis",
          position: function (pt: [number, number]) {
            return [pt[0] + 10, "25%"];
          }
        },
        xAxis: {
          type: "category",
          data: date
        },
        yAxis: {
          type: "value",
          inverse: true,
          splitNumber: 3,
          axisLabel: {
            formatter: (value: number) => `${value.toFixed(2)} ms`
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
            animation: false,
            data: this.chartDataFrameTime.map(v => v[1].toFixed(2)),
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
            animation: false,
            data: this.chartDataFrameTimeGL.map(v => v[1].toFixed(2)),
            markLine: {
              symbol: "diamond",
              data: markLines,
              animation: false,
              label: {
                show: true,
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
    selectFrame(args: any) {
      if (args.componentType === "markLine") {
        this.moduleGraphStore.loadFrame(args.value);
      } else {
        this.moduleGraphStore.loadFrame(args.dataIndex);
      }
    }
  },
  watch: {
    currentFrame() {
      this.updateChart();
    },
    globalData() {
      this.updateChart();
    }
  }
});
</script>

<template>
  <div id="GlobalTimeline">
    <div id="GlobalTimelineInnerContainer">
      <v-chart :option="option" autoresize class="chart" @click="selectFrame" ref="globalTimeline" />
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
