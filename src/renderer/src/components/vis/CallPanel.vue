<script lang="ts">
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
</script>

<script setup lang="ts">
  import {q, useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {History, HistoryFrame, ModuleGraphCall} from "@types";
  import * as d3 from "d3";
  import type {
    EChartsOption,
    GridComponentOption,
    LineSeriesOption,
    MarkLineComponentOption,
    TitleComponentOption,
    TooltipComponentFormatterCallback,
    XAXisComponentOption,
    YAXisComponentOption
  } from "echarts";
  import {graphic} from "echarts/core";
  import type {CallbackDataParams, TopLevelFormatterParams} from "echarts/types/dist/shared";
  import type {IJSPanelOptions} from "jspanel4";
  import {computed, onMounted, provide, ref, watch} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import JsPanel from "./JsPanel.vue";

  type OptionDataValue = string | number | Date;
  type ChartType = "SINGLE" | "BAND";
  type Slot = "FIRST" | "SECOND";

  provide(THEME_KEY.toString(), "megamol");

  const moduleGraphStore = useModuleGraphStore();
  const props = defineProps<{
    parent: string;
  }>();
  const api = ref("CPU");
  const apis = ref(["CPU", "OpenGL"]);
  const currentColor = ref("#28548c");
  const currentHistory = ref<History>({} as History);
  const secondColor = ref("#6c757d");
  const secondHistory = ref<History>();
  const option = ref<EChartsOption>();
  const visible = ref(true);
  const call = computed(
    () => moduleGraphStore.moduleGraph.calls.filter(c => c.parent === props.parent)[0] as ModuleGraphCall
  );
  const callbacks = computed<string[]>(() => Array.from(new Set(currentFrames.value.map(f => f.name))));
  const callOptions = computed<IJSPanelOptions>(() => ({
    config: options.value,
    headerTitle: call.value.parent,
    contentSize: {
      width: "1280px",
      height: "380px"
    }
  }));
  const currentFrame = computed(() => moduleGraphStore.currentFrame);
  const currentFrames = computed(() => currentHistory.value!.frames.filter(f => f.api === api.value));
  const dzStart = computed(() => Math.max(0, currentFrame.value - 30));
  const dzEnd = computed(() => Math.min(Math.max(...currentFrames.value.map(f => f.frame)), currentFrame.value + 30));
  const el = ref<HTMLElement>();
  const frameNumbersCurrent = computed(() => pad(currentFrame.value, 90));
  const global_cpu = computed(() =>
    moduleGraphStore.globalData.frametime.filter(g => frameNumbersCurrent.value.includes(g.frame))
  );
  const global_gpu = computed(() =>
    moduleGraphStore.globalData.frametime_gl.filter(g => frameNumbersCurrent.value.includes(g.frame))
  );
  const metric = computed(() => moduleGraphStore.metric);
  const secondFrame = computed(() => moduleGraphStore.secondFrame);
  const options = computed(() => moduleGraphStore.panelDefaultOptions);

  watch(api, updateChart);
  watch(metric, updateChart);

  onMounted(() => {
    loadData().then(data => {
      currentHistory.value = data[0]!;
      secondHistory.value = data[1]!;
      el.value!.style.height = `${Math.max(500, currentHistory.value.callbacks.length * 250)}px`;
      updateChart();
    });
  });

  async function loadData(): Promise<(void | History)[]> {
    return Promise.all([
      q.add(() => window.api.getHistory(props.parent, currentFrame.value), {priority: 1}),
      q.add(() => window.api.getHistory(props.parent, secondFrame.value), {priority: 1})
    ]);
  }

  function makeXAxisOption(data: number[], gridIdx: number, slot: Slot): XAXisComponentOption {
    return {
      type: "category",
      data: data,
      gridIndex: gridIdx,
      show: true,
      axisPointer: {
        label: {
          show: true,
          backgroundColor: slot === "FIRST" ? currentColor.value : secondColor.value
        }
      }
    };
  }
  function makeYAxisOption(gridIdx: number): YAXisComponentOption {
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
  }

  function makeGlobalReference(cb: string, refData: number[], xAxisIdx: number, yAxisIdx: number): LineSeriesOption {
    return {
      name: `${cb},Global ${api.value === "CPU" ? "FrameTime" : "FrameTimeGL"},GLO`,
      lineStyle: {
        color: api.value === "CPU" ? "#eee" : "#aaa",
        type: "dotted",
        width: 1
      },
      itemStyle: {
        color: api.value === "CPU" ? "#eee" : "#aaa"
      },
      type: "line",
      symbol: "none",
      data: refData,
      xAxisIndex: xAxisIdx,
      yAxisIndex: yAxisIdx,
      connectNulls: true
    } as LineSeriesOption;
  }

  function makeSeriesBand(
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
        color: slot === "FIRST" ? currentColor.value : secondColor.value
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
        color: slot === "FIRST" ? currentColor.value : secondColor.value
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
        color: slot === "FIRST" ? currentColor.value : secondColor.value
      },
      xAxisIndex: xAxisIdx,
      yAxisIndex: yAxisIdx,
      connectNulls: true,
      symbol: "none"
    });
    return result;
  }

  function makeSeries(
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
          const metrics: number[] = hf[metric.value];
          timeSeries.push([d3.min(metrics) as number, d3.median(metrics) as number, d3.max(metrics) as number]);
        } else {
          timeSeries.push([hf[metric.value][0]]);
        }
      } else {
        timeSeries.push([Number.NaN, Number.NaN, Number.NaN]);
      }
    }

    if (chartType === "BAND") {
      label = slot === "FIRST" ? `${cb},Reference` : `${cb},Variant`;
      const band = makeSeriesBand(
        timeSeries.map(ts => [ts[0], ts[1], ts[2]]),
        xAxisIdx,
        yAxisIdx,
        label,
        slot
      );
      if (slot === "FIRST") {
        band[0].markLine = makeCurrentFrameMarker(
          frameRange.indexOf(moduleGraphStore.currentFrame),
          `Frame: ${moduleGraphStore.currentFrame}`
        );
      }
      result.push(...band);
    } else if (chartType === "SINGLE") {
      label = slot === "FIRST" ? `${cb},Reference` : `${cb},Variant`;
      const s = makeSeriesSingle(
        label,
        timeSeries.map(ts => ts[0]),
        xAxisIdx,
        yAxisIdx,
        slot
      );
      if (slot === "FIRST") {
        s.markLine = makeCurrentFrameMarker(
          frameRange.indexOf(moduleGraphStore.currentFrame),
          `Frame: ${moduleGraphStore.currentFrame}`
        );
      }
      result.push(s);
    }
    return {label: label, series: result};
  }

  function makeCurrentFrameMarker(x: number, name: string): MarkLineComponentOption {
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
  }

  function makeSeriesSingle(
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
        color: slot === "FIRST" ? currentColor.value : secondColor.value
      },
      xAxisIndex: xAxisIdx,
      yAxisIndex: yAxisIdx,
      connectNulls: true,
      symbol: "none"
    };
  }

  function updateChart(): void {
    const xAxes: XAXisComponentOption[] = [];
    const yAxes: YAXisComponentOption[] = [];
    const grids: GridComponentOption[] = [];
    const series: LineSeriesOption[] = [];
    const legendData: string[] = [];
    const titles: TitleComponentOption[] = [];

    let xidx = 0;
    let yidx = 0;

    callbacks.value.forEach((cb, idx) => {
      const ref_data =
        api.value === "CPU" ? global_cpu.value.map(cpu => cpu.total_time) : global_gpu.value.map(gl => gl.total_time);
      const global_data = makeGlobalReference(cb, ref_data, xidx, yidx);
      series.push(global_data);
      legendData.push(global_data.name! as string);

      xAxes.push(makeXAxisOption(frameNumbersCurrent.value, idx, "FIRST"));
      yAxes.push(makeYAxisOption(idx));

      const s = makeSeries(frameNumbersCurrent.value, currentFrames.value, cb, xidx, yidx, "FIRST");
      series.push(...s.series);

      xidx += 1;

      if (Object.keys(secondHistory.value!).includes("frames")) {
        const frameNumbersSecond = pad(secondFrame.value, 90);
        xAxes.push(makeXAxisOption(frameNumbersSecond, idx, "SECOND"));
        const secondFrames = secondHistory.value!.frames.filter(f => f.api === api.value);
        const s2 = makeSeries(frameNumbersSecond, secondFrames, cb, xidx, yidx, "SECOND");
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

    option.value = {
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
          startValue: frameNumbersCurrent.value.indexOf(dzStart.value),
          endValue: frameNumbersCurrent.value.indexOf(dzEnd.value),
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
      `CallPanel for ${props.parent} at f${currentFrame.value} is zoomed to [${dzStart.value},${dzEnd.value}].`
    );
  }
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
      <main ref="el">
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
