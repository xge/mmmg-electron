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
    ECElementEvent,
    EChartsOption,
    LineSeriesOption,
    MarkLineComponentOption
  } from "echarts";
  import {graphic} from "echarts";
  import {computed, provide, ref, watch} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import ScreenshotComponent from "./ScreenshotComponent.vue";

  type Slot = "FIRST" | "SECOND";

  provide(THEME_KEY.toString(), "megamol");

  const moduleGraphStore = useModuleGraphStore();
  const option = ref<EChartsOption>();
  const picking = ref<Slot>("FIRST");
  const targetTime = ref<string>("None");
  const targetTimes = ref<(string | number)[]>([
    "None",
    8.33 * 1000000,
    16.67 * 1000000,
    33.33 * 1000000,
    100 * 1000000
  ]);
  const showMinMax = ref(false);
  const currentFrame = computed(() => moduleGraphStore.currentFrame);
  const datadir = computed(() => moduleGraphStore.datadir);
  const secondFrame = computed(() => moduleGraphStore.secondFrame);
  const frames = computed(() => Array.from(new Set(globalData.value.frametime.map(f => f.frame))));
  const globalData = computed(() => moduleGraphStore.globalData);
  const events = computed(() => moduleGraphStore.events);
  const tracks = computed(() => moduleGraphStore.tracks);
  const trackNames = computed(() => moduleGraphStore.trackNames);
  const globalTimeline = ref<typeof VChart>();

  const frametimesDataset = computed(() => {
    const dataset = [] as (string | number)[][];
    dataset.push(["frame", "frametime", "frametimegl", "markers"]);
    moduleGraphStore.globalData.frametime.forEach(ft => dataset.push([ft.frame, ft.total_time]));
    moduleGraphStore.globalData.frametime_gl.forEach((ft, idx) => {
      const i = idx + 1; // to account for manually added header
      if (dataset[i][0] === ft.frame) {
        dataset[i][2] = ft.total_time;
        dataset[i][3] = 0;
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

  watch(showMinMax, updateMarker);
  watch(currentFrame, updateReferenceMarker);
  watch(secondFrame, updateVariantMarker);
  watch(targetTime, updateMarker);
  watch(globalData, initChart);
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
    option.value = {
      legend: {
        data: [
          {
            name: "CPU"
          },
          {
            name: "GPU"
          },
          {
            name: "Events"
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
        formatter: tooltipFormatter,
        valueFormatter: v => `${(parseFloat(v as string) / 1000000).toFixed(2)} ms`,
        position: (pt: [number, number]): (string | number)[] => {
          return [pt[0] + 25, "25%"];
        },
        axisPointer: {
          type: "cross"
        }
      },
      toolbox: {
        feature: {
          saveAsImage: {},
          magicType: {
            type: ["line", "bar"]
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
          max: frames.value.at(-1),
          type: "value",
          alignTicks: true,
          axisLine: {onZero: true},
          position: "top"
        },
        {
          gridIndex: 1,
          min: 0,
          max: frames.value.at(-1),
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
          id: "tracks",
          source: trackData.value
        }
      ],
      series: [
        {
          name: "CPU",
          connectNulls: true,
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "max",
          selectedMode: "multiple",
          symbol: "circle",
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "frametime"
          }
        } as LineSeriesOption,
        {
          name: "GPU",
          connectNulls: true,
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "max",
          selectedMode: "multiple",
          symbol: "circle",
          datasetId: "frametimes",
          encode: {
            x: "frame",
            y: "frametimegl"
          }
        } as LineSeriesOption,
        {
          name: "Events",
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "lttb",
          selectedMode: false,
          symbolSize: 0,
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
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "lttb",
          selectedMode: false,
          silent: true,
          symbolSize: 0,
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
          xAxisIndex: 0,
          yAxisIndex: 0,
          type: "line",
          sampling: "lttb",
          selectedMode: false,
          silent: true,
          symbolSize: 0,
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
    };
  }

  function loadSession(): void {
    moduleGraphStore.loadSession();
  }

  function saveSession(): void {
    moduleGraphStore.saveSession();
  }

  function scrollTo(frame: number): void {
    globalTimeline.value!.dispatchAction({
      type: "dataZoom",
      dataZoomIndex: 0,
      startValue: frame - 90,
      endValue: frame + 90
    });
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
    const start = params.data[params.dimensionNames!.indexOf("start")];
    const end = params.data[params.dimensionNames!.indexOf("end")];
    const label = params.data[params.dimensionNames!.indexOf("label")];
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
    if (params.componentType === "series" && params.componentSubType === "line") {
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

  function updateMarker(): void {
    const vc = globalTimeline.value!;
    const series: BarSeriesOption[] = [];
    const data: MarkLineComponentOption["data"] = [];

    if (showMinMax.value) {
      data.push([
        {
          // Use the same name with starting and ending point
          name: "Minimum to Maximum",
          label: {},
          type: "max",
          symbol: "arrow",
          lineStyle: {
            color: "#84122a",
            type: "solid",
            width: 2
          }
        },
        {
          type: "min",
          label: {},
          symbol: "none"
        }
      ]);
    }

    if (targetTime.value !== "None") {
      data.push({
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
      });
    }

    series.push({
      markLine: {
        symbol: "none",
        animation: false,
        data: data,
        silent: true,
        label: {
          show: true
        }
      }
    });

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

  function updateReferenceMarker(): void {
    updateFrameMarker("Reference", currentFrame.value);
  }

  function updateVariantMarker(): void {
    updateFrameMarker("Variant", secondFrame.value);
  }
</script>

<template>
  <div id="GlobalTimeline">
    <div class="d-flex flex-row gap-1 h-100">
      <div class="p-3">
        <p class="ControlHeader">Data Directory</p>
        <div class="input-group mb-4">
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

        <p class="ControlHeader">Session</p>
        <div class="input-group mb-4">
          <button class="btn btn-secondary" type="button" @click="loadSession()">
            <i class="bi bi-folder2-open" />
            Load
          </button>
          <button class="btn btn-secondary ms-2" type="button" @click="saveSession()">
            <i class="bi bi-floppy" />
            Save
          </button>
        </div>

        <p class="ControlHeader">Global Timeline</p>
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
            <label for="targetTimeSelectGlobal" class="mr-3">Frame budget:</label>
          </div>
          <div class="form-check mb-4">
            <input class="form-check-input" type="checkbox" id="cbShowMinMax" v-model="showMinMax" />
            <label class="form-check-label" for="cbShowMinMax">Highlight Min/Max?</label>
          </div>
        </form>
      </div>
      <v-chart ref="globalTimeline" :option="option" autoresize class="chart" @click="handleClick" />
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

<style lang="scss" scoped>
  #GlobalTimeline {
    height: 450px;
    flex: 0 0 450px;
    width: 100%;
    border-bottom: 2px solid var(--bs-secondary);
    background-color: var(--bs-dark);
  }

  .chart {
    flex: 1 0;
  }

  .ControlsContainer {
    flex: 0 0 640px;
    color: white;
    background-color: #000020;
    border-left: 2px solid var(--bs-secondary);
    overflow: hidden;
  }

  .ControlHeader {
    font-variant: small-caps;
    margin-bottom: 0.5rem;
  }
</style>
