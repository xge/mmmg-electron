<script lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {graphic} from "echarts";
  import type {
    BarSeriesOption,
    CustomSeriesOption,
    CustomSeriesRenderItem,
    CustomSeriesRenderItemAPI,
    CustomSeriesRenderItemParams,
    CustomSeriesRenderItemReturn,
    EChartsOption,
    LineSeriesOption,
    ECElementEvent,
    MarkLineComponentOption
  } from "echarts";
  import {defineComponent} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import ScreenshotComponent from "./ScreenshotComponent.vue";

  type Slot = "FIRST" | "SECOND";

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
      targetTime: "None",
      targetTimes: ["None", 8.33 * 1000000, 16.67 * 1000000, 33.33 * 1000000, 100 * 1000000],
      showMinMax: false
    }),
    computed: {
      currentEvent() {
        return this.moduleGraphStore.currentEvent;
      },
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
      },
      datadir() {
        return this.moduleGraphStore.datadir;
      },
      secondFrame() {
        return this.moduleGraphStore.secondFrame;
      },
      frames() {
        return Array.from(new Set(this.globalData.frametime.map(f => f.frame)));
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
      eventsDataset() {
        const dataset = [] as (string | number)[][];
        dataset.push(["frame", "value"]);
        this.moduleGraphStore.events.forEach(e => dataset.push([e.frame, this.globalMaxVal]));
        return dataset;
      },
      frametimesDataset() {
        const dataset = [] as (string | number)[][];
        dataset.push(["frame", "frametime", "frametimegl"]);
        this.moduleGraphStore.globalData.frametime.forEach(ft => dataset.push([ft.frame, ft.total_time]));
        this.moduleGraphStore.globalData.frametime_gl.forEach((ft, idx) => {
          const i = idx + 1; // to account for manually added header
          if (dataset[i][0] === ft.frame) {
            dataset[i][2] = ft.total_time;
          }
        });
        return dataset;
      },
      tracks() {
        return this.moduleGraphStore.tracks;
      },
      trackNames(): string[] {
        return this.moduleGraphStore.trackNames;
      },
      trackData(): (string | number)[][] {
        const trackData: (string | number)[][] = [];
        trackData.push(["track", "start", "end", "duration", "label", "color"]);
        this.tracks.forEach((track, idx) => {
          track.ranges.forEach(r => {
            trackData.push([idx, r.start, r.end, r.end - r.start, r.label, track.color]);
          });
        });
        return trackData;
      }
    },
    watch: {
      async showMinMax() {
        this.updateMarker();
      },
      currentFrame() {
        this.updateMarker();
      },
      secondFrame() {
        this.updateMarker();
      },
      globalData() {
        this.initChart();
      },
      targetTime() {
        this.updateMarker();
      },
      tracks: {
        handler() {
          const vc = this.$refs.globalTimeline as typeof VChart;
          const option = vc.getOption();
          const yAxis = option.yAxis;
          yAxis[1].data = this.trackNames;
          vc.setOption({
            yAxis: yAxis,
            dataset: [
              {
                id: "tracks",
                source: this.trackData
              }
            ]
          });
        },
        deep: true
      }
    },
    methods: {
      initChart(): void {
        const markLines = this.events.map(ev => ({
          xAxis: ev.frame,
          name: ev.label
        }));

        this.option = {
          legend: {
            data: [
              {
                name: "CPU"
              },
              {
                name: "GPU"
              }
            ]
          },
          textStyle: {
            fontFamily: "system-ui",
            fontSize: 10
          },
          tooltip: {
            trigger: "axis",
            formatter: this.tooltipFormatter,
            // @ts-expect-error I don't care!
            valueFormatter: v => `${(parseFloat(v) / 1000000).toFixed(2)} ms`,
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
              max: this.frames.at(-1),
              type: "value",
              alignTicks: true,
              axisLine: {onZero: true},
              position: "top"
            },
            {
              gridIndex: 1,
              min: 0,
              max: this.frames.at(-1),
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
              data: this.trackNames,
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
              dimensions: ["frame", "frametime", "frametimegl"],
              source: this.frametimesDataset
            },
            {
              id: "events",
              dimensions: ["frame", "event"],
              source: this.eventsDataset
            },
            {
              id: "tracks",
              source: this.trackData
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
              symbol: "circle",
              datasetId: "frametimes",
              encode: {
                x: "frame",
                y: "frametimegl"
              },
              markLine: {
                symbol: "diamond",
                data: markLines,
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
      },
      loadSession() {
        this.moduleGraphStore.loadSession();
      },
      saveSession() {
        this.moduleGraphStore.saveSession();
      },
      scrollTo(frame: number) {
        const vc = this.$refs.globalTimeline as typeof VChart;
        vc.dispatchAction({
          type: "dataZoom",
          dataZoomIndex: 0,
          startValue: frame - 90,
          endValue: frame + 90
        });
      },
      selectFrame(params: ECElementEvent): void {
        if (params.componentType === "series" && params.componentSubType === "line") {
          // load frame
          const frame = params.dataIndex;
          if (this.picking === "FIRST") {
            this.moduleGraphStore.loadFrame(frame);
          } else {
            this.moduleGraphStore.loadDiff(this.currentFrame, frame);
          }
        } else if (params.componentType === "markLine") {
          // load event
          const frame = params.value as number;
          if (this.picking === "FIRST") {
            this.moduleGraphStore.loadFrame(frame);
          } else {
            this.moduleGraphStore.loadDiff(this.currentFrame, frame);
          }
        } else if (params.componentType === "series" && params.componentSubType === "custom") {
          const start = params.data[params.dimensionNames!.indexOf("start")];
          const end = params.data[params.dimensionNames!.indexOf("end")];
          const label = params.data[params.dimensionNames!.indexOf("label")];
          const vc = this.$refs.globalTimeline as typeof VChart;
          vc.dispatchAction({
            type: "dataZoom",
            dataZoomIndex: 0,
            startValue: start,
            endValue: end
          });
          // load boxplots
          this.moduleGraphStore.trackName = params.name;
          this.moduleGraphStore.trackLabel = label;
        }
      },
      tooltipFormatter(params): string {
        const frame = params[0].axisValue;
        const tracks = this.moduleGraphStore.getTracksByFrame(frame);
        let message = "";
        message += `<div class="mb-1">`;
        message += `<strong>Frame ${frame}</strong>`;
        message += `</div>`;
        params.forEach(param => {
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
      },
      updateMarker(): void {
        const vc = this.$refs.globalTimeline as typeof VChart;
        const series: BarSeriesOption[] = [];
        const data: MarkLineComponentOption["data"] = [];
        data.push({
          xAxis: this.currentFrame,
          lineStyle: {
            color: "white",
            type: "solid",
            width: 2
          }
        });

        if (this.showMinMax) {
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

        if (this.targetTime !== "None") {
          data.push({
            name: "Frame Budget",
            yAxis: this.targetTime,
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
        if (this.secondFrame > -1) {
          series[0].markLine!.data!.push({
            xAxis: this.secondFrame
          });
        }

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
      <!-- @vue-expect-error Problem with `option` in ECharts typing. -->
      <v-chart ref="globalTimeline" :option="option" autoresize class="chart" @click="selectFrame" />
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
