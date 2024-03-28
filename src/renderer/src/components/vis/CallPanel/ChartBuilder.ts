import type {
  EChartsOption,
  GridComponentOption,
  LineSeriesOption,
  MarkLineComponentOption,
  TitleComponentOption,
  XAXisComponentOption,
  YAXisComponentOption
} from "echarts";

import type {CallApiType, HistoryFrame, Metric} from "@types";

import * as d3 from "d3";
import {graphic} from "echarts/core";
import type {CallbackDataParams} from "echarts/types/dist/shared";
import pad from "@renderer/utils/pad";

type OptionDataValue = string | number | Date;
type ChartType = "SINGLE" | "BAND";
type Slot = "FIRST" | "SECOND";

export default class ChartBuilder {
  callbacks: string[] = [];
  metric: Metric = "total_time";
  api: CallApiType = "CPU";
  parent: string;
  currentFrame: number = 0;
  secondFrame: number = 0;
  currentColor = "#28548c";
  secondColor = "#6c757d";

  constructor(parent: string) {
    this.parent = parent;
  }

  #getFrameNumbersCurrent(): number[] {
    return pad(this.currentFrame, 90);
  }

  #makeGlobalReference(cb: string, refData: number[], xAxisIdx: number, yAxisIdx: number): LineSeriesOption {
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
  }

  #makeXAxisOption(data: number[], gridIdx: number, slot: Slot): XAXisComponentOption {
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
  }

  #makeYAxisOption(gridIdx: number): YAXisComponentOption {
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

  #makeSeries(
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
      const band = this.#makeSeriesBand(
        timeSeries.map(ts => [ts[0], ts[1], ts[2]]),
        xAxisIdx,
        yAxisIdx,
        label,
        slot
      );
      if (slot === "FIRST") {
        band[0].markLine = this.#makeCurrentFrameMarker(
          frameRange.indexOf(this.currentFrame),
          `Frame: ${this.currentFrame}`
        );
      }
      result.push(...band);
    } else if (chartType === "SINGLE") {
      label = slot === "FIRST" ? `${cb},Reference` : `${cb},Variant`;
      const s = this.#makeSeriesSingle(
        label,
        timeSeries.map(ts => ts[0]),
        xAxisIdx,
        yAxisIdx,
        slot
      );
      if (slot === "FIRST") {
        s.markLine = this.#makeCurrentFrameMarker(frameRange.indexOf(this.currentFrame), `Frame: ${this.currentFrame}`);
      }
      result.push(s);
    }
    return {label: label, series: result};
  }

  #makeSeriesBand(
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
      stack: `confidence-band-${slot}`,
      symbol: "none",
      lineStyle: {
        width: 0
      }
    });

    const gradients = {
      FIRST: new graphic.LinearGradient(0, 0, 0, 1, [
        {
          offset: 0,
          color: "rgba(40, 84, 140, 0.3)"
        },
        {
          offset: 1,
          color: "rgba(242, 239, 238, 0.1)"
        }
      ]),
      SECOND: new graphic.LinearGradient(0, 0, 0, 1, [
        {
          offset: 0,
          color: "rgba(108, 117, 125, 0.3)"
        },
        {
          offset: 1,
          color: "rgba(242, 239, 238, 0.1)"
        }
      ])
    };

    result.push({
      name: `${name},MAX`,
      type: "line",
      data: data.map(ts => ts[2]),
      itemStyle: {
        color: slot === "FIRST" ? this.currentColor : this.secondColor
      },
      xAxisIndex: xAxisIdx,
      yAxisIndex: yAxisIdx,
      stack: `confidence-band-${slot}`,
      symbol: "none",
      lineStyle: {
        width: 0
      },
      areaStyle: {
        color: gradients[slot]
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
  }

  #makeCurrentFrameMarker(x: number, name: string): MarkLineComponentOption {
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

  #makeSeriesSingle(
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
  }

  #tooltipFormatter(params: CallbackDataParams | CallbackDataParams[]): string {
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
          default:
            break;
        }
      });
      message += `<p>All metrics shown are ${this.metric}</p>`;
      message += "</p>";
      return message;
    }
  }

  build(ref_data: number[], currentFrames: HistoryFrame[], secondFrames: HistoryFrame[]): EChartsOption {
    const xAxes: XAXisComponentOption[] = [];
    const yAxes: YAXisComponentOption[] = [];
    const grids: GridComponentOption[] = [];
    const series: LineSeriesOption[] = [];
    const legendData: string[] = [];
    const titles: TitleComponentOption[] = [];

    let xidx = 0;
    let yidx = 0;

    this.callbacks.forEach((cb, idx) => {
      const global_data = this.#makeGlobalReference(cb, ref_data, xidx, yidx);
      series.push(global_data);
      legendData.push(global_data.name! as string);

      xAxes.push(this.#makeXAxisOption(this.#getFrameNumbersCurrent(), idx, "FIRST"));
      yAxes.push(this.#makeYAxisOption(idx));

      const s = this.#makeSeries(this.#getFrameNumbersCurrent(), currentFrames, cb, xidx, yidx, "FIRST");
      series.push(...s.series);

      xidx += 1;

      if (secondFrames) {
        const frameNumbersSecond = pad(this.secondFrame, 90);
        xAxes.push(this.#makeXAxisOption(frameNumbersSecond, idx, "SECOND"));
        const s2 = this.#makeSeries(frameNumbersSecond, secondFrames, cb, xidx, yidx, "SECOND");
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

    const dzStart = Math.max(0, this.currentFrame - 30);
    const dzEnd = Math.min(Math.max(...currentFrames.map(f => f.frame)), this.currentFrame + 30);

    console.debug(`CallPanel for ${this.parent} at f${this.currentFrame} is zoomed to [${dzStart},${dzEnd}].`);
    const result = {
      title: titles,
      xAxis: xAxes,
      yAxis: yAxes,
      textStyle: {
        fontFamily: "system-ui",
        fontSize: 10
      },
      tooltip: {
        formatter: params => this.#tooltipFormatter(params),
        valueFormatter: (value: OptionDataValue | OptionDataValue[]): string =>
          `${((value as number) / 1000000).toFixed(2)} ms`
      },
      dataZoom: [
        {
          type: "inside",
          rangeMode: ["value", "value"],
          startValue: this.#getFrameNumbersCurrent().indexOf(dzStart),
          endValue: this.#getFrameNumbersCurrent().indexOf(dzEnd),
          xAxisIndex: xAxes.map((_value, index) => index)
        }
      ],
      axisPointer: {
        show: true,
        triggerTooltip: true,
        link: [
          {
            xAxisIndex: "all"
          },
          {
            yAxisIndex: "all"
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
    console.log(result);
    return result;
  }
}
