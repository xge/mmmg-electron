<script lang="ts">
  import {graphic} from "echarts/core";
  import type {
    EChartsOption,
    GridComponentOption,
    LineSeriesOption,
    MarkLineComponentOption,
    XAXisComponentOption,
    YAXisComponentOption,
    TitleComponentOption,
    TooltipComponentFormatterCallback
  } from "echarts";
  import type {CallbackDataParams, TopLevelFormatterParams} from "echarts/types/dist/shared";
  import {defineComponent} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import type {History, HistoryFrame, ModuleGraphCall} from "@types";
  import {q, useModuleGraphStore} from "@renderer/stores/modulegraph";
  import JsPanel from "./JsPanel.vue";
  import * as d3 from "d3";

  type OptionDataValue = string | number | Date;
  type ChartType = "SINGLE" | "BAND";
  type Slot = "FIRST" | "SECOND";

  function* range(start: number, end: number): Generator<number> {
    yield start;
    if (start === end) return;
    yield* range(start + 1, end);
  }

  function pad(ref: number, window: number): number[] {
    const start = Math.max(0, ref - window);
    const end = Math.min(ref + window);
    return [...range(start, end)];
  }

  const tooltipFormatter: TooltipComponentFormatterCallback<TopLevelFormatterParams> = (
    params: CallbackDataParams | CallbackDataParams[]
  ): string => {
    if (typeof params === "string") {
      return params;
    } else {
      let message = "";
      let currentHeading = params[0].seriesName.split(",")[0];
      message += `<p><strong>${currentHeading}</strong>`;
      (params as CallbackDataParams[]).forEach(param => {
        const [cb, name, valType] = param.seriesName!.split(",");

        if (cb !== currentHeading) {
          currentHeading = cb;
          message += `</p><p><strong>${currentHeading}</strong>`;
        }

        switch (valType) {
          case "VAL":
          case "GLO":
            message += `<br/>${param.marker}${name}: <strong>${((param.value as number) / 1000000).toFixed(
              2
            )}</strong> ms`;
            break;
          case "MED":
            message += `<br/>${param.marker}${name}: <strong>${((param.value as number) / 1000000).toFixed(
              2
            )}</strong> ms (Median)`;
            break;
        }
      });
      message += "</p>";
      return message;
    }
  };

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
      currentColor: "#28548c",
      currentHistory: {} as History,
      secondColor: "#6c757d",
      secondHistory: {} as History,
      option: {} as EChartsOption,
      visible: true
    }),
    computed: {
      call() {
        return this.moduleGraphStore.moduleGraph.calls.filter(c => c.parent === this.parent)[0] as ModuleGraphCall;
      },
      callbacks() {
        return Array.from(new Set(this.currentFrames.map(f => f.name)));
      },
      callOptions() {
        return {
          config: this.options,
          headerTitle: this.call.parent,
          contentSize: {
            width: "1280px",
            height: "380px"
          }
        };
      },
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
      },
      currentFrames() {
        return this.currentHistory.frames.filter(f => f.api === this.api);
      },
      dzStart() {
        return Math.max(0, this.currentFrame - 30);
      },
      dzEnd() {
        return Math.min(Math.max(...this.currentFrames.map(f => f.frame)), this.currentFrame + 30);
      },
      frameNumbersCurrent() {
        return pad(this.currentFrame, 90);
      },
      global_cpu() {
        return this.moduleGraphStore.globalData.frametime.filter(g => this.frameNumbersCurrent.includes(g.frame));
      },
      global_gpu() {
        return this.moduleGraphStore.globalData.frametime_gl.filter(g => this.frameNumbersCurrent.includes(g.frame));
      },
      metric() {
        return this.moduleGraphStore.metric;
      },
      secondFrame() {
        return this.moduleGraphStore.secondFrame;
      },
      options() {
        return this.moduleGraphStore.panelDefaultOptions;
      },
      title() {
        return `API: ${this.api}`;
      }
    },
    watch: {
      api() {
        this.updateChart();
      },
      metric() {
        this.updateChart();
      }
    },
    mounted() {
      this.loadData().then(data => {
        this.currentHistory = data[0]!;
        this.secondHistory = data[1]!;
        this.vChartHeight = this.callbacks.length * 200;
        const el = this.$refs.main as HTMLElement;
        el.style.height = `${Math.max(500, this.currentHistory.callbacks.length * 250)}px`;
        this.updateChart();
      });
    },
    methods: {
      async loadData(): Promise<(void | History)[]> {
        return Promise.all([
          q.add(() => window.api.getHistory(this.parent, this.currentFrame), {priority: 1}),
          q.add(() => window.api.getHistory(this.parent, this.secondFrame), {priority: 1})
        ]);
      },
      makeCurrentFrameMarker(x: number, name: string): MarkLineComponentOption {
        return {
          symbol: "none",
          lineStyle: {
            color: "rgb(242, 239, 238)",
            type: "solid",
            width: 1
          },
          data: [
            {
              xAxis: x,
              name: name
            }
          ],
          label: {
            show: false
          }
        };
      },
      makeGlobalReference(cb: string, refData: number[], xAxisIdx: number, yAxisIdx: number): LineSeriesOption {
        return {
          name: `${cb},Global ${this.api === "CPU" ? "FrameTime" : "FrameTimeGL"},GLO`,
          lineStyle: {
            color: this.api === "CPU" ? "#eee" : "#aaa",
            type: "dotted",
            width: 1
          },
          itemStyle: {
            color: this.api === "CPU" ? "#eee" : "#aaa"
          },
          type: "line",
          symbol: "none",
          data: refData,
          xAxisIndex: xAxisIdx,
          yAxisIndex: yAxisIdx,
          connectNulls: true
        } as LineSeriesOption;
      },
      makeSeries(
        frameRange: number[],
        currentFrames: HistoryFrame[],
        cb: string,
        xAxisIdx: number,
        yAxisIdx: number,
        slot: Slot = "FIRST"
      ): {label: string; series: LineSeriesOption[]} {
        const result: LineSeriesOption[] = [];
        let label;
        let chartType: ChartType = "SINGLE";
        const data = currentFrames.filter(f => f.name == cb);
        const timeSeries: number[][] = [];
        for (const f of frameRange) {
          const hf = data.find(hf => hf.frame === f);
          if (hf) {
            if (hf.frame_indices.length > 1) {
              chartType = "BAND";
              const metrics: number[] = hf[this.metric];
              timeSeries.push([d3.min(metrics) as number, d3.median(metrics) as number, d3.max(metrics) as number]);
            } else {
              timeSeries.push([hf[this.metric][0]]);
            }
          } else {
            timeSeries.push([Number.NaN, Number.NaN, Number.NaN]);
          }
        }

        if (chartType === "BAND") {
          label = slot === "FIRST" ? `${cb},Reference` : `${cb},Variant`;
          const band = this.makeSeriesBand(
            timeSeries.map(ts => [ts[0], ts[1], ts[2]]),
            xAxisIdx,
            yAxisIdx,
            label,
            slot
          );
          if (slot === "FIRST") {
            band[0].markLine = this.makeCurrentFrameMarker(
              frameRange.indexOf(this.moduleGraphStore.currentFrame),
              `Frame: ${this.moduleGraphStore.currentFrame}`
            );
          }
          result.push(...band);
        } else if (chartType === "SINGLE") {
          label = slot === "FIRST" ? `${cb},Reference` : `${cb},Variant`;
          const s = this.makeSeriesSingle(
            label,
            timeSeries.map(ts => ts[0]),
            xAxisIdx,
            yAxisIdx,
            slot
          );
          if (slot === "FIRST") {
            s.markLine = this.makeCurrentFrameMarker(
              frameRange.indexOf(this.moduleGraphStore.currentFrame),
              `Frame: ${this.moduleGraphStore.currentFrame}`
            );
          }
          result.push(s);
        }
        return {label: label, series: result};
      },
      makeSeriesBand(
        data: number[][],
        xAxisIdx: number,
        yAxisIdx: number,
        name: string,
        slot: Slot = "FIRST"
      ): LineSeriesOption[] {
        const result: LineSeriesOption[] = [];
        result.push({
          name: `${name},MIN`,
          type: "line",
          data: data.map(ts => ts[0]),
          itemStyle: {
            color: slot === "FIRST" ? this.currentColor : this.secondColor
          },
          xAxisIndex: xAxisIdx,
          yAxisIndex: yAxisIdx,
          stack: "confidence-band",
          symbol: "none",
          lineStyle: {
            width: 0
          }
        });

        result.push({
          name: `${name},MAX`,
          type: "line",
          data: data.map(ts => ts[2]),
          itemStyle: {
            color: slot === "FIRST" ? this.currentColor : this.secondColor
          },
          xAxisIndex: xAxisIdx,
          yAxisIndex: yAxisIdx,
          stack: "confidence-band",
          symbol: "none",
          lineStyle: {
            width: 0
          },
          areaStyle: {
            color: new graphic.LinearGradient(0, 0, 0, 1, [
              {
                offset: 0,
                color: "rgb(103, 0, 31)"
              },
              {
                offset: 1,
                color: "rgb(242, 239, 238)"
              }
            ])
          }
        });
        result.push({
          name: `${name},MED`,
          type: "line",
          data: data.map(ts => ts[1]),
          itemStyle: {
            color: slot === "FIRST" ? this.currentColor : this.secondColor
          },
          xAxisIndex: xAxisIdx,
          yAxisIndex: yAxisIdx,
          connectNulls: true,
          symbol: "none"
        });
        return result;
      },
      makeSeriesSingle(
        name: string,
        data: number[],
        xAxisIdx: number,
        yAxisIdx: number,
        slot: Slot = "FIRST"
      ): LineSeriesOption {
        return {
          name: `${name},VAL`,
          type: "line",
          data: data,
          itemStyle: {
            color: slot === "FIRST" ? this.currentColor : this.secondColor
          },
          xAxisIndex: xAxisIdx,
          yAxisIndex: yAxisIdx,
          connectNulls: true,
          symbol: "none"
        };
      },
      makeXAxisOption(data: number[], gridIdx: number, slot: Slot): XAXisComponentOption {
        return {
          type: "category",
          data: data,
          gridIndex: gridIdx,
          show: true,
          axisPointer: {
            label: {
              show: true,
              backgroundColor: slot === "FIRST" ? this.currentColor : this.secondColor
            }
          }
        };
      },
      makeYAxisOption(gridIdx: number): YAXisComponentOption {
        return {
          type: "value",
          gridIndex: gridIdx,
          show: true,
          alignTicks: true,
          splitNumber: 3,
          axisLabel: {
            formatter: (value: number) => `${value / 1000000} ms`
          },
          axisPointer: {
            label: {
              formatter: params => `${((params.value as number) / 1000000).toFixed(2)} ms`
            }
          }
        };
      },
      updateChart() {
        const xAxes: XAXisComponentOption[] = [];
        const yAxes: YAXisComponentOption[] = [];
        const grids: GridComponentOption[] = [];
        const series: LineSeriesOption[] = [];
        const legendData: string[] = [];
        const titles: TitleComponentOption[] = [];

        let xidx = 0;
        let yidx = 0;

        this.callbacks.forEach((cb, idx) => {
          const ref_data =
            this.api === "CPU" ? this.global_cpu.map(cpu => cpu.total_time) : this.global_gpu.map(gl => gl.total_time);
          const global_data = this.makeGlobalReference(cb, ref_data, xidx, yidx);
          series.push(global_data);
          legendData.push(global_data.name! as string);

          xAxes.push(this.makeXAxisOption(this.frameNumbersCurrent, idx, "FIRST"));
          yAxes.push(this.makeYAxisOption(idx));

          const s = this.makeSeries(this.frameNumbersCurrent, this.currentFrames, cb, xidx, yidx, "FIRST");
          series.push(...s.series);

          xidx += 1;

          if (Object.keys(this.secondHistory).includes("frames")) {
            const frameNumbersSecond = pad(this.secondFrame, 90);
            xAxes.push(this.makeXAxisOption(frameNumbersSecond, idx, "SECOND"));
            const secondFrames = this.secondHistory.frames.filter(f => f.api === this.api);
            const s2 = this.makeSeries(frameNumbersSecond, secondFrames, cb, xidx, yidx, "SECOND");
            series.push(...s2.series);
            xidx += 1;
          }
          yidx += 1;

          const top = 50 + idx * 200;
          grids.push({
            top: top,
            height: 150,
            left: 250,
            right: 15,
            bottom: 0,
            show: true,
            containLabel: false
          } as GridComponentOption);

          titles.push({
            text: cb,
            top: top
          } as TitleComponentOption);
        });

        const legendSelected = {};
        legendData.forEach(ld => (legendSelected[ld] = false));

        this.option = {
          title: titles,
          xAxis: xAxes,
          yAxis: yAxes,
          textStyle: {
            fontFamily: "system-ui",
            fontSize: 10
          },
          tooltip: {
            trigger: "axis",
            formatter: tooltipFormatter,
            valueFormatter: (value: OptionDataValue | OptionDataValue[]): string =>
              `${((value as number) / 1000000).toFixed(2)} ms`,
            axisPointer: {
              type: "cross"
            }
          },
          dataZoom: [
            {
              type: "inside",
              rangeMode: ["value", "value"],
              startValue: this.frameNumbersCurrent.indexOf(this.dzStart),
              endValue: this.frameNumbersCurrent.indexOf(this.dzEnd),
              xAxisIndex: xAxes.map((_value, index) => index)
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
            data: legendData,
            selected: legendSelected,
            show: true,
            formatter: (param): string => {
              const [legendCb, legendName, _legendValType] = param.split(",");
              return `Show/Hide ${legendName} for ${legendCb}`;
            }
            // orient: "vertical"
          },
          grid: grids
        } as EChartsOption;
        console.debug(
          `CallPanel for ${this.parent} at f${this.currentFrame} is zoomed to [${this.dzStart},${this.dzEnd}].`
        );
      }
    }
  });
</script>
<template>
  <JsPanel :visible="visible" :options="callOptions" @close="moduleGraphStore.deselectCall(call)">
    <div class="CallDetail">
      <header>
        <div>
          <small v-if="currentHistory.callbacks">
            <span class="ref-marker" :style="{backgroundColor: currentColor}" />
            Reference at Frame {{ currentFrame }}
            <span v-if="secondFrame > -1">
              and
              <span class="ref-marker" :style="{backgroundColor: secondColor}" />
              Variant at Frame {{ secondFrame }}
            </span>
          </small>
        </div>
        <div>
          <label for="selectApi">API:</label>
          <select id="selectApi" v-model="api">
            <option v-for="a in apis" :key="a" :value="a">
              {{ a }}
            </option>
          </select>
        </div>
      </header>
      <main ref="main">
        <v-chart :option="option" autoresize />
      </main>
    </div>
  </JsPanel>
</template>

<style lang="scss" scoped>
  .CallDetail {
    color: white;
  }

  .CallDetail > header {
    /* padding: 1em; */
    // background-color: var(--bs-info-bg-subtle);
    display: flex;
    justify-content: space-evenly;
    align-items: center;
    height: 24px;
  }

  .CallDetail > main {
    min-height: 380px;
  }

  span.ref-marker {
    display: inline-block;
    margin-left: 4px;
    border-radius: 10px;
    width: 10px;
    height: 10px;
  }
</style>
