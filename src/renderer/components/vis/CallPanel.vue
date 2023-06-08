<script lang="ts">
  import VChart, {THEME_KEY} from "vue-echarts";
  import {LegendComponent, SingleAxisComponent, TitleComponent, TooltipComponent} from "echarts/components";
  import {CanvasRenderer} from "echarts/renderers";
  import {LineChart} from "echarts/charts";
  import {defineComponent} from "vue";
  import {useModuleGraphStore, q} from "../../stores/modulegraph";
  import JsPanel from "./JsPanel.vue";
  import {graphic, use} from "echarts/core";
  import type {ModuleGraphCall, History, HistoryFrame} from "../../../types";
  import type {EChartsOption, GridOption, LineSeriesOption, XAXisOption, YAXisOption} from "echarts/types/dist/shared";

  use([CanvasRenderer, LineChart, TitleComponent, LegendComponent, TooltipComponent, SingleAxisComponent]);

  export default defineComponent({
    name: "CallPanel",
    components: {
      JsPanel,
      VChart
    },
    provide: {
      [THEME_KEY.toString()]: "megamol"
    },
    props: {parent: {type: String, required: true}},
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      api: "CPU",
      apis: ["CPU", "OpenGL"],
      history: {} as History,
      nr_apis: 0,
      nr_callbacks: 0,
      nr_entries: 0,
      option: {} as EChartsOption,
      visible: true
    }),
    computed: {
      call() {
        return this.moduleGraphStore.moduleGraph.calls.filter(c => c.parent === this.parent)[0] as ModuleGraphCall;
      },
      callOptions() {
        return {
          config: this.options,
          headerTitle: this.call.parent,
          headerControls: {
            maximize: "remove",
            close: {size: "sm"}
          }
        };
      },
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
      },
      options() {
        return this.moduleGraphStore.panelDefaultOptions;
      },
      title() {
        return `API: ${this.api}`;
      }
    },
    watch: {
      api: function () {
        this.updateChart();
      },
      currentFrame: async function () {
        q.add(() => window.api.getHistory(this.parent, this.currentFrame), {priority: 1}).then(data => {
          this.history = data!;
          this.nr_entries = data!.frames.length;
          this.nr_callbacks = data!.callbacks.length;
          this.nr_apis = data!.apis.length;
          this.updateChart();
        });
      }
    },
    mounted() {
      q.add(() => window.api.getHistory(this.parent, this.currentFrame), {priority: 1}).then(data => {
        this.history = data!;
        this.nr_entries = data!.frames.length;
        this.nr_callbacks = data!.callbacks.length;
        this.nr_apis = data!.apis.length;
        const el = this.$refs.main as HTMLElement;
        el.style.height = `${this.history.callbacks.length * 180}px`;
        this.updateChart();
      });
    },
    methods: {
      updateChart() {
        const frames = [] as HistoryFrame[];
        for (const value of this.history.frames) {
          if (value.api === this.api) {
            frames.push(value);
          }
        }

        /**
         * For each callback of the current api plot the following:
         *  - global perf as line
         *  - parent perf (single or band)
         *  - if diff: ???
         */

        const dzStart = Math.max(0, this.currentFrame - 30);
        const dzEnd = Math.min(Math.max(...frames.map(f => f.frame)), this.currentFrame + 30);

        const callbacks: string[] = Array.from(new Set(frames.map(f => f.name)));
        const frameNumbers: number[] = Array.from(new Set(frames.map(f => f.frame)));
        const global_cpu = this.moduleGraphStore.globalData.frametime.filter(g => frameNumbers.includes(g.frame));
        const global_gl = this.moduleGraphStore.globalData.frametime_gl.filter(g => frameNumbers.includes(g.frame));

        const xAxes: XAXisOption[] = [];
        const yAxes: YAXisOption[] = [];
        const grids: GridOption[] = [];
        const series: LineSeriesOption[] = [];
        const legendData: string[] = [];

        callbacks.forEach((cb, idx) => {
          let chartType: "SINGLE" | "BAND" = "SINGLE";
          const data = frames.filter(f => f.name == cb);
          const timeSeries: number[][] = [];
          for (const f of frameNumbers) {
            const hf = data.find(hf => hf.frame === f)!;
            if (hf.frame_indices.length > 1) {
              chartType = "BAND";
            }
            timeSeries.push([
              hf.st_min,
              hf.st_median,
              hf.st_max,
              global_cpu.find(g => g.frame === f)!.total_time,
              global_gl.find(g => g.frame === f)!.total_time
            ]);
          }

          const ref_data =
            this.api === "CPU" ? timeSeries.map(ts => ts[3].toFixed(2)) : timeSeries.map(ts => ts[4].toFixed(2));

          series.push({
            name: `Global ${this.api === "CPU" ? "FrameTime" : "FrameTimeGL"}`,
            lineStyle: {
              color: this.api === "CPU" ? "gainsboro" : "gray"
            },
            itemStyle: {
              color: this.api === "CPU" ? "gainsboro" : "gray"
            },
            type: "line",
            symbol: "none",
            data: ref_data,
            xAxisIndex: idx,
            yAxisIndex: idx,
            connectNulls: true
          });

          xAxes.push({
            type: "category",
            data: frameNumbers,
            gridIndex: idx,
            show: true
          });
          yAxes.push({
            type: "value",
            gridIndex: idx,
            show: true,
            alignTicks: true,
            splitNumber: 3,
            axisLabel: {
              formatter: (value: number) => `${Math.ceil(value)} ms`
            }
          });
          if (chartType === "BAND") {
            series.push({
              name: `${cb}: Median`,
              type: "line",
              data: timeSeries.map(ts => ts[1].toFixed(2)),
              xAxisIndex: idx,
              yAxisIndex: idx,
              connectNulls: true,
              symbol: "none",
              markLine: {
                symbol: "none",
                lineStyle: {
                  color: "rgb(242, 239, 238)",
                  type: "solid",
                  width: 1
                },
                data: [
                  {
                    xAxis: frameNumbers.indexOf(this.moduleGraphStore.currentFrame),
                    name: `Frame: ${this.moduleGraphStore.currentFrame}`
                  }
                ],
                label: {
                  show: false
                }
              }
            });
            series.push({
              name: `${cb}: Min`,
              type: "line",
              data: timeSeries.map(ts => ts[0].toFixed(2)),
              xAxisIndex: idx,
              yAxisIndex: idx,
              stack: "confidence-band",
              symbol: "none",
              lineStyle: {
                width: 0
              }
            });
            legendData.push(`${cb}: Median`);
            series.push({
              name: `${cb}: Max`,
              type: "line",
              data: timeSeries.map(ts => ts[2].toFixed(2)),
              xAxisIndex: idx,
              yAxisIndex: idx,
              stack: "confidence-band",
              symbol: "none",
              lineStyle: {
                width: 0
              },
              areaStyle: {
                color: new graphic.LinearGradient(0, 0, 0, 1, [
                  {
                    offset: 0,
                    color: "rgb(242, 239, 238)"
                  },
                  {
                    offset: 1,
                    color: "rgb(103, 0, 31)"
                  }
                ])
              }
            });
          } else if (chartType === "SINGLE") {
            series.push({
              name: cb,
              type: "line",
              data: timeSeries.map(ts => ts[1].toFixed(2)),
              xAxisIndex: idx,
              yAxisIndex: idx,
              connectNulls: true,
              symbol: "none",
              markLine: {
                symbol: "none",
                lineStyle: {
                  color: "rgb(242, 239, 238)",
                  type: "solid",
                  width: 1
                },
                data: [
                  {
                    xAxis: frameNumbers.indexOf(this.moduleGraphStore.currentFrame),
                    name: `Frame: ${this.moduleGraphStore.currentFrame}`
                  }
                ],
                label: {
                  show: false
                }
              }
            });
            legendData.push(cb);
          }

          grids.push({
            top: `${10 + idx * Math.ceil(100 / callbacks.length)}%`,
            height: `${Math.ceil(100 / callbacks.length) - 15}%`,
            show: true
          });
        });

        this.option = {
          title: {
            text: this.title
          },
          xAxis: xAxes,
          yAxis: yAxes,
          textStyle: {
            fontFamily: "system-ui",
            fontSize: 10
          },
          tooltip: {
            trigger: "axis"
          },
          dataZoom: [
            {
              type: "inside",
              rangeMode: ["value", "value"],
              startValue: frameNumbers.indexOf(dzStart),
              endValue: frameNumbers.indexOf(dzEnd),
              xAxisIndex: xAxes.map(x => x.gridIndex!)
            }
          ],
          axisPointer: {
            link: [
              {
                xAxisIndex: "all"
              }
            ]
          },
          series: series,
          legend: {
            // top: "33%",
            // right: 2,
            data: legendData
            // orient: "vertical"
          },
          grid: grids
        };
        console.debug(`CallPanel for ${this.parent} at f${this.currentFrame} is zoomed to [${dzStart},${dzEnd}].`);
      }
    }
  });
</script>
<template>
  <JsPanel :visible="visible" :options="callOptions" @close="moduleGraphStore.selectCall(call)">
    <div class="CallDetail">
      <header>
        <div>
          <small>
            This call contains {{ nr_entries }} entries in {{ nr_callbacks }} callbacks across {{ nr_apis }} APIs.
          </small>
        </div>
        <div>
          <label for="selectApi">API:</label>
          <select id="selectApi" v-model="api">
            <option v-for="a in apis" :key="a" :value="a">{{ a }}</option>
          </select>
        </div>
      </header>
      <main ref="main">
        <v-chart :option="option" autoresize class="chart" />
      </main>
    </div>
  </JsPanel>
</template>

<style lang="scss">
  .CallDetail {
    height: 360px;
    width: 640px;
    color: white;
  }

  .CallDetail > header {
    /* padding: 1em; */
    background-color: #28548c;
    display: flex;
    justify-content: space-evenly;
    align-items: center;
    height: 24px;
  }

  .CallDetail > main {
    height: 336px;
  }
</style>
