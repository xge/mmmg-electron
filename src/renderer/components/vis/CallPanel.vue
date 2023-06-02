<script lang="ts">
  import VChart, {THEME_KEY} from "vue-echarts";
  import {LegendComponent, SingleAxisComponent, TitleComponent, TooltipComponent} from "echarts/components";
  import {CanvasRenderer} from "echarts/renderers";
  import {LineChart} from "echarts/charts";
  import {defineComponent} from "vue";
  import {useModuleGraphStore, q} from "../../stores/modulegraph";
  import JsPanel from "./JsPanel.vue";
  import {graphic, use} from "echarts/core";
  import type {ModuleGraphCall, History, HistoryFrame} from "~shared/types";
  import type {EChartsOption, GridOption, SeriesOption, XAXisOption, YAXisOption} from "echarts/types/dist/shared";

  use([CanvasRenderer, LineChart, TitleComponent, LegendComponent, TooltipComponent, SingleAxisComponent]);

  export default defineComponent({
    name: "CallPanel",
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    components: {
      JsPanel,
      VChart
    },
    provide: {
      /* @ts-ignore */
      [THEME_KEY]: "megamol"
    },
    props: {parent: {type: String, required: true}},
    data: () => ({
      api: "CPU",
      apis: ["CPU", "OpenGL"],
      history: {} as History,
      nr_apis: 0,
      nr_callbacks: 0,
      nr_entries: 0,
      option: {} as EChartsOption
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
          },
          onclosed: () => {
            this.moduleGraphStore.selectCall(this.call);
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
    methods: {
      updateChart() {
        const frames = [] as HistoryFrame[];
        for (const value of this.history.frames) {
          if (value.api === this.api) {
            frames.push(value);
          }
        }

        const callbacks: string[] = Array.from(new Set(frames.map(f => f.name)));
        const frameNumbers: number[] = Array.from(new Set(frames.map(f => f.frame)));
        const global_cpu = this.moduleGraphStore.globalData.frametime.filter(g => frameNumbers.includes(g.frame));
        const global_gl = this.moduleGraphStore.globalData.frametime_gl.filter(g => frameNumbers.includes(g.frame));

        const xAxes: XAXisOption[] = [];
        const yAxes: YAXisOption[] = [];
        const grids: GridOption[] = [];
        const series: SeriesOption[] = [];
        const legendData: string[] = [];

        callbacks.forEach((cb, idx) => {
          let chartType: "SINGLE" | "BAND" = "SINGLE";
          const data = frames.filter(f => f.name == cb);
          const timeSeries = [];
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
            name: `Global FrameTime${this.api !== "CPU" ? "_GL" : ""}`,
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
              formatter: (value: number) => `${value.toFixed(2)} ms`
            }
          });
          if (chartType === "BAND") {
            // @ts-ignore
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
                animation: false,
                lineStyle: {
                  color: "rgb(242, 239, 238)",
                  type: "solid",
                  width: 1
                },
                data: [
                  {
                    xAxis: frameNumbers.indexOf(this.moduleGraphStore.currentFrame),
                    name: this.moduleGraphStore.currentFrame
                  }
                ],
                label: {
                  show: false
                }
              }
            });
            // @ts-ignore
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
            // @ts-ignore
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
            // @ts-ignore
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
                animation: false,
                lineStyle: {
                  color: "rgb(242, 239, 238)",
                  type: "solid",
                  width: 1
                },
                data: [
                  {
                    xAxis: frameNumbers.indexOf(this.moduleGraphStore.currentFrame),
                    name: this.moduleGraphStore.currentFrame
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
      }
    },
    mounted() {
      q.add(() => window.electron.getHistory(this.parent, this.currentFrame), {priority: 1}).then(data => {
        this.history = data!;
        this.nr_entries = data!.frames.length;
        this.nr_callbacks = data!.callbacks.length;
        this.nr_apis = data!.apis.length;
        const el = this.$refs.main as HTMLElement;
        el.style.height = `${this.history.callbacks.length * 180}px`;
        this.updateChart();
      });
    },
    watch: {
      api: function () {
        this.updateChart();
      },
      currentFrame: async function () {
        q.add(() => window.electron.getHistory(this.parent, this.currentFrame), {priority: 1}).then(data => {
          this.history = data!;
          this.nr_entries = data!.frames.length;
          this.nr_callbacks = data!.callbacks.length;
          this.nr_apis = data!.apis.length;
          this.updateChart();
        });
      }
    }
  });
</script>
<template>
  <JsPanel :visible="true" :options="callOptions">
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
            <option v-for="api in apis" :key="api" :value="api">{{ api }}</option>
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
