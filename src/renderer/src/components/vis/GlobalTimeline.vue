<script lang="ts">
  function renderTrackItem(
    params: CustomSeriesRenderItemParams,
    api: CustomSeriesRenderItemAPI
  ): CustomSeriesRenderItemReturn {
    const categoryIndex = api.value("track");
    const start = api.coord([api.value("start"), categoryIndex]);
    const end = api.coord([api.value("end"), categoryIndex]);
    const height = api.size!([0, 1])[1] * 0.6;
    const rectShape = graphic.clipRectByRect(
      {
        x: start[0],
        y: start[1] - height / 2,
        width: end[0] - start[0],
        height: height
      },
      {
        // @ts-expect-error: TS2339
        x: params.coordSys.x,
        // @ts-expect-error: TS2339
        y: params.coordSys.y,
        // @ts-expect-error: TS2339
        width: params.coordSys.width,
        // @ts-expect-error: TS2339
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
          fill: api.value("color"),
          opacity: 0.8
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
      } as CustomSeriesRenderItemReturn)
    );
  }
</script>

<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {
    BarSeriesOption,
    CustomSeriesOption,
    CustomSeriesRenderItem,
    CustomSeriesRenderItemAPI,
    CustomSeriesRenderItemParams,
    CustomSeriesRenderItemReturn,
    DatasetComponentOption,
    ECElementEvent,
    EChartsOption,
    LineSeriesOption
  } from "echarts";
  import {graphic} from "echarts";
  import {computed, provide, ref, watch} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";

  provide(THEME_KEY.toString(), "megamol");

  const props = defineProps<{
    scrollTo: number | undefined;
  }>();

  const moduleGraphStore = useModuleGraphStore();
  const option = ref<EChartsOption>();
  const picking = computed(() => moduleGraphStore.picking);
  const currentFrame = computed(() => moduleGraphStore.currentFrame);
  const secondFrame = computed(() => moduleGraphStore.secondFrame);
  const frames = computed(() => Array.from(new Set(globalData.value.frametime.map(f => f.frame))));
  const globalData = computed(() => moduleGraphStore.globalData);
  const events = computed(() => moduleGraphStore.events);
  const stackData = computed(() => moduleGraphStore.stackData);
  const targetTime = computed(() => moduleGraphStore.targetTime);
  const tracks = computed(() => moduleGraphStore.tracks);
  const trackNames = computed(() => moduleGraphStore.trackNames);
  const globalTimeline = ref<typeof VChart>();

  const frametimesDataset = computed(() => {
    const dataset = [] as (string | number)[][];
    dataset.push(["frame", "frametime", "frametimegl", "markers"]);
    globalData.value.frametime.forEach(ft => dataset.push([ft.frame, ft.total_time]));
    globalData.value.frametime_gl.forEach((ft, idx) => {
      const i = idx + 1; // to account for manually added header
      if (dataset[i][0] === ft.frame) {
        dataset[i][2] = ft.total_time;
        dataset[i][3] = Number.NaN;
      }
    });
    return dataset;
  });

  const trackData = computed(() => {
    const tD: (string | number)[][] = [];
    tD.push(["track", "start", "end", "duration", "label", "color"]);
    tracks.value.forEach((track, idx) => {
      track.ranges.forEach(r => {
        tD.push([idx, r.start, r.end, r.end - r.start, r.label, track.color]);
      });
    });
    return tD;
  });

  watch(currentFrame, () => updateFrameMarker("Reference", currentFrame.value));
  watch(secondFrame, () => updateFrameMarker("Variant", secondFrame.value));
  watch(targetTime, updateFrameBudgetMarker);
  watch(globalData, initChart);
  watch(() => props.scrollTo, handleScrollTo);
  watch(
    tracks,
    () => {
      const vc = globalTimeline.value!;
      const option = vc.getOption();
      const yAxis = option.yAxis;
      yAxis[1].data = trackNames.value;
      vc.setOption({
        yAxis: yAxis,
        dataset: [
          {
            id: "tracks",
            source: trackData.value
          }
        ]
      });
    },
    {deep: true}
  );

  function initChart(): void {
    const stackedSeries: BarSeriesOption[] = [];
    const stackedOptions: DatasetComponentOption[] = [];
    const parentsCPU = Array.from(
      new Set(stackData.value.filter(d => d.type === "Call" && d.api === "CPU").map(d => d.parent))
    );
    parentsCPU.forEach(p => {
      stackedOptions.push({
        id: `${p}-cpu`,
        fromDatasetId: "stacks",
        transform: [
          {
            type: "filter",
            config: {
              and: [
                {dimension: "type", value: "Call"},
                {dimension: "api", value: "CPU"},
                {dimension: "parent", value: p}
              ]
            }
          },
          {
            type: "ecSimpleTransform:aggregate",
            config: {
              resultDimensions: [
                {name: "frame", from: "frame"},
                {name: "total", from: "self_time", method: "sum"}
              ],
              groupBy: "frame"
            }
          }
        ]
      });
      stackedSeries.push({
        name: `CPU: ${p}`,
        stack: "cpu",
        datasetId: `${p}-cpu`,
        emphasis: {
          focus: "series"
        },
        type: "bar",
        encode: {
          x: "frame",
          y: "total"
        }
      } as BarSeriesOption);
    });

    const parentsGPU = Array.from(
      new Set(stackData.value.filter(d => d.type === "Call" && d.api === "OpenGL").map(d => d.parent))
    );
    parentsGPU.forEach(p => {
      stackedOptions.push({
        id: `${p}-gpu`,
        fromDatasetId: "stacks",
        transform: [
          {
            type: "filter",
            config: {
              and: [
                {dimension: "type", value: "Call"},
                {dimension: "api", value: "OpenGL"},
                {dimension: "parent", value: p}
              ]
            }
          },
          {
            type: "ecSimpleTransform:aggregate",
            config: {
              resultDimensions: [
                {name: "frame", from: "frame"},
                {name: "total", from: "self_time", method: "sum"}
              ],
              groupBy: "frame"
            }
          }
        ]
      });
      stackedSeries.push({
        name: `GPU: ${p}`,
        datasetId: `${p}-gpu`,
        stack: "gpu",
        emphasis: {
          focus: "series"
        },
        type: "bar",
        encode: {
          x: "frame",
          y: "total"
        }
      } as BarSeriesOption);
    });

    console.log(stackedOptions);
    console.log(stackedSeries);

    const o = {
      legend: {
        data: [
          {
            name: "CPU",
            inactiveColor: "#333"
          },
          {
            name: "GPU",
            inactiveColor: "#333"
          },
          {
            name: "Events",
            icon: "diamond",
            itemStyle: {
              color: "#aaa"
            },
            inactiveColor: "#333"
          }
        ]
      },
      textStyle: {
        fontFamily: "system-ui",
        fontSize: 10
      },
      tooltip: {
        trigger: "axis",
        triggerOn: "mousemove",
        transitionDuration: 0,
        formatter: tooltipFormatter,
        valueFormatter: v => `${(parseFloat(v as string) / 1000000).toFixed(2)} ms`,
        position: (pt: [number, number]): (string | number)[] => {
          return [pt[0] + 25, "10%"];
        },
        axisPointer: {
          type: "cross"
        }
      },
      toolbox: {
        feature: {
          saveAsImage: {
            name: `global-timeline-${crypto.randomUUID()}`,
            pixelRatio: 2
          }
        }
      },
      axisPointer: {
        link: [
          {
            xAxisIndex: "all"
          }
        ]
      },
      grid: [
        {top: "7%", height: "50%", right: "10%"},
        {top: "70%", height: "25%"}
      ],
      xAxis: [
        {
          gridIndex: 0,
          min: 0,
          // max: frames.value.at(-1),
          type: "value",
          alignTicks: true,
          axisLine: {onZero: true},
          position: "top"
        },
        {
          gridIndex: 1,
          min: 0,
          // max: frames.value.at(-1),
          type: "value",
          alignTicks: true,
          axisLine: {onZero: true}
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
          data: trackNames.value,
          type: "category"
        }
      ],
      dataZoom: [
        {
          type: "inside",
          filterMode: "weakFilter",
          xAxisIndex: 0
        },
        {
          type: "slider",
          filterMode: "weakFilter",
          top: "60%",
          xAxisIndex: [0, 1]
        },
        {
          type: "slider",
          filterMode: "none",
          right: "7%",
          top: "7%",
          yAxisIndex: [0],
          orient: "vertical",
          dataBackground: {
            lineStyle: {
              opacity: 0.0
            },
            areaStyle: {
              opacity: 0.0
            }
          },
          selectedDataBackground: {
            lineStyle: {
              opacity: 0.0
            },
            areaStyle: {
              opacity: 0.0
            }
          }
        }
      ],
      dataset: [
        {
          id: "frametimes",
          dimensions: frametimesDataset.value[0] as string[],
          source: frametimesDataset.value
        },
        {
          id: "stacks",
          source: stackData.value
        },
        {
          id: "tracks",
          source: trackData.value
        },
        {
          id: "cpu-global",
          fromDatasetId: "stacks",
          transform: {
            type: "filter",
            config: {
              and: [
                {dimension: "parent", value: "BuiltIn"},
                {dimension: "name", value: "FrameTime"}
              ]
            }
          }
        },
        {
          id: "gpu-global",
          fromDatasetId: "stacks",
          transform: {
            type: "filter",
            config: {
              and: [
                {dimension: "parent", value: "BuiltIn"},
                {dimension: "name", value: "FrameTimeGL"}
              ]
            }
          }
        },
        ...stackedOptions
      ],
      series: [
        {
          name: "CPU",
          stack: "cpu",
          connectNulls: true,
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "max",
          symbol: "circle",
          datasetId: "cpu-global",
          encode: {
            x: "frame",
            y: "total_time"
          }
        } as LineSeriesOption,
        {
          name: "GPU",
          stack: "gpu",
          connectNulls: true,
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "max",
          symbol: "circle",
          datasetId: "gpu-global",
          encode: {
            x: "frame",
            y: "total_time"
          }
        } as LineSeriesOption,
        ...stackedSeries,
        {
          name: "Events",
          stack: "cpu",
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          selectedMode: false,
          symbolSize: 0,
          itemStyle: {
            color: "#aaa"
          },
          lineStyle: {
            width: 0
          },
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "markers"
          },
          markLine: {
            symbol: "diamond",
            data: events.value.map(ev => ({
              xAxis: ev.frame,
              name: ev.label
            })),
            animation: false,
            label: {
              show: true,
              formatter: "Event at Frame {c}",
              position: "middle"
            },
            lineStyle: {
              color: "#aaa"
            }
          }
        } as LineSeriesOption,
        {
          name: "Reference",
          stack: "cpu",
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          selectedMode: false,
          silent: true,
          symbolSize: 0,
          itemStyle: {
            color: "#aaa"
          },
          lineStyle: {
            width: 0
          },
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "markers"
          },
          markLine: {
            symbol: "none",
            animation: false,
            lineStyle: {
              color: "#28548c",
              type: "solid",
              width: 4
            },
            label: {
              formatter: () => "Reference"
            }
          }
        } as LineSeriesOption,
        {
          name: "Variant",
          stack: "gpu",
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          selectedMode: false,
          silent: true,
          symbolSize: 0,
          itemStyle: {
            color: "#aaa"
          },
          lineStyle: {
            width: 0
          },
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "markers"
          },
          markLine: {
            symbol: "none",
            animation: false,
            lineStyle: {
              color: "#6c757d",
              type: "solid",
              width: 4
            },
            label: {
              formatter: () => "Variant"
            }
          }
        } as LineSeriesOption,
        {
          name: "Annotation",
          type: "custom",
          renderItem: renderTrackItem as CustomSeriesRenderItem,
          xAxisIndex: 1,
          yAxisIndex: 1,
          encode: {
            x: [1, 2],
            y: 0,
            // itemName: 4,
            tooltip: 4
            // seriesName: 0,
            // itemId: 4,
            // itemGroupId: 0
          },
          datasetId: "tracks",
          tooltip: {
            show: false
          }
        } as CustomSeriesOption
      ]
    } as EChartsOption;
    console.log(o);
    option.value = o;
  }

  function handleScrollTo(frame: number | undefined): void {
    if (frame !== undefined) {
      globalTimeline.value!.dispatchAction({
        type: "dataZoom",
        dataZoomIndex: 0,
        startValue: frame - 90,
        endValue: frame + 90
      });
    }
  }

  function selectDataIndex(first: number, second?: number): void {
    // Deselect old selection
    globalTimeline.value!.dispatchAction({
      type: "unselect",
      batch: [
        {
          seriesName: ["CPU", "GPU"],
          dataIndex: currentFrame.value
        },
        {
          seriesName: ["CPU", "GPU"],
          dataIndex: secondFrame.value
        }
      ]
    });
    console.debug("Unselect: ", [currentFrame.value, secondFrame.value]);

    // Update selection
    if (second === undefined) {
      globalTimeline.value!.dispatchAction({
        type: "select",
        seriesName: ["CPU", "GPU"],
        dataIndex: first
      });
      console.debug("Select: ", first);
    } else {
      globalTimeline.value!.dispatchAction({
        type: "select",
        seriesName: ["CPU", "GPU"],
        batch: [
          {
            seriesName: ["CPU", "GPU"],
            dataIndex: first
          },
          {
            seriesName: ["CPU", "GPU"],
            dataIndex: second
          }
        ]
      });
      console.debug("Select: ", [first, second]);
    }
  }

  function selectFrame(frame: number): void {
    if (picking.value === "FIRST") {
      moduleGraphStore.loadFrame(frame);
      if (secondFrame.value === -1) {
        selectDataIndex(frame);
      } else {
        moduleGraphStore.loadDiff(frame, secondFrame.value);
        selectDataIndex(frame, secondFrame.value);
      }
    } else {
      moduleGraphStore.loadDiff(currentFrame.value, frame);
      selectDataIndex(currentFrame.value, frame);
    }
  }

  function handleFrameClick(params: ECElementEvent): void {
    const frame = params.dataIndex;
    selectFrame(frame);
  }

  function handleEventClick(params: ECElementEvent): void {
    const frame = params.value as number;
    selectFrame(frame);
  }

  function handleAnnotationClick(params: ECElementEvent): void {
    const start = params.data![params.dimensionNames!.indexOf("start")];
    const end = params.data![params.dimensionNames!.indexOf("end")];
    const label = params.data![params.dimensionNames!.indexOf("label")];
    globalTimeline.value!.dispatchAction({
      type: "dataZoom",
      dataZoomIndex: 0,
      startValue: start,
      endValue: end
    });
    // load boxplots
    moduleGraphStore.trackName = params.name;
    moduleGraphStore.trackLabel = label;
  }

  function handleClick(params: ECElementEvent): void {
    if (params.componentType === "series" && ["line", "bar"].includes(params.componentSubType)) {
      handleFrameClick(params);
    } else if (params.componentType === "markLine") {
      handleEventClick(params);
    } else if (params.componentType === "series" && params.componentSubType === "custom") {
      handleAnnotationClick(params);
    }
  }

  function tooltipFormatter(params): string {
    const frame = params[0].axisValue;
    const tracks = moduleGraphStore.getTracksByFrame(frame);
    let message = "";
    message += `<div class="mb-1">`;
    message += `<strong>Frame ${frame}</strong>`;
    message += `</div>`;
    params
      .filter(p => !["Events", "Reference", "Variant"].includes(p.seriesName))
      .forEach(param => {
        message += `<div class="mb-1">`;
        message += `${param.marker}${param.seriesName}: `;
        message += `<strong>${(param.value[param.seriesIndex + 1] / 1000000).toFixed(2)}</strong> ms`;
        message += "</div>";
      });

    // trick to reverse without mutating: create new array!
    [...tracks].reverse().forEach(track => {
      message += `<div class="mb-1">`;
      message += `<span style="color:white;padding-left:5px;padding-right:5px;border-radius:5px;background-color:${track.color}">${track.ranges[0].label}</span>`;
      message += `</div>`;
    });
    return message;
  }

  function updateFrameBudgetMarker(): void {
    const vc = globalTimeline.value!;
    const series: BarSeriesOption[] = [
      {
        markLine: {
          symbol: "none",
          animation: false,
          data: [
            {
              name: "Frame Budget",
              yAxis: targetTime.value,
              lineStyle: {
                color: "#84122a",
                type: "dotted",
                width: 2
              },
              label: {
                formatter: params => `${params.name}: ${(params.value as number) / 1000000} ms`
              }
            }
          ],
          silent: true,
          label: {
            show: true
          }
        }
      }
    ];

    vc.setOption({
      series: series,
      dataZoom: vc.getOption().dataZoom
    });
  }

  function updateFrameMarker(name: string, frame: number): void {
    const vc = globalTimeline.value!;
    const option = {
      series: {
        name: name,
        markLine: {
          data: [{xAxis: frame}]
        }
      },
      dataZoom: vc.getOption().dataZoom
    };
    vc.setOption(option);
    selectDataIndex(currentFrame.value, secondFrame.value);
  }
</script>

<template>
  <v-chart ref="globalTimeline" :option="option" autoresize class="chart" @click="handleClick" />
</template>

<style lang="scss" scoped>
  .chart {
    flex: 1 0;
  }
</style>
