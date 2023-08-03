<script lang="ts">
  import {Tooltip} from "bootstrap";
  import {interpolateRdBu, scaleSequential, max, min, median, mean} from "d3";
  import {defineComponent} from "vue";
  import type {EventRow, GlobalData, GlobalResultRow} from "@types";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import DivergentBar from "./DivergentBar.vue";
  import JsPanel from "./JsPanel.vue";

  const LABEL_DELIMITER = "^";
  const EVENT_DELIMITER = "|";

  type API = "CPU" | "GPU";
  type AGG_FUNC = "None" | "min" | "max" | "median" | "avg";

  type EventLogRow = EventRow & {
    ssim?: number;
  };

  type AGG_FUNCS = {
    [key: string]: (event: number, range: GlobalResultRow[]) => number;
  };
  const AGG_FUNCS: AGG_FUNCS = {
    None: (event: number, range: GlobalResultRow[]): number => {
      const f = range.find(row => row.frame === event);
      if (f !== undefined) {
        return f.total_time;
      } else {
        return 0.0;
      }
    },
    min: (_event: number, range: GlobalResultRow[]): number => {
      return min(range.map(row => row.total_time))!;
    },
    max: (_event: number, range: GlobalResultRow[]): number => {
      return max(range.map(row => row.total_time))!;
    },
    median: (_event: number, range: GlobalResultRow[]): number => {
      return median(range.map(row => row.total_time))!;
    },
    avg: (_event: number, range: GlobalResultRow[]): number => {
      return mean(range.map(row => row.total_time))!;
    }
  };

  export default defineComponent({
    components: {DivergentBar, JsPanel},
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      aggregation: "None" as AGG_FUNC,
      aggregations: ["None", "min", "median", "avg", "max"] as AGG_FUNC[],
      api: "CPU" as API,
      apis: ["CPU", "GPU"] as API[],
      eventDelimiter: EVENT_DELIMITER,
      filter: undefined,
      filterInput: undefined,
      labelDelimiter: LABEL_DELIMITER,
      ssimCache: {} as {
        [key: string]: number;
      },
      targetTime: 33.33 * 1000000,
      targetTimes: [8.33 * 1000000, 16.67 * 1000000, 33.33 * 1000000, 100 * 1000000],
      defaultTimes: [8.33 * 1000000, 16.67 * 1000000, 33.33 * 1000000, 100 * 1000000]
    }),
    computed: {
      currentEvent() {
        return this.moduleGraphStore.currentEvent;
      },
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
      },
      secondEvent() {
        return this.moduleGraphStore.secondEvent;
      },
      secondFrame() {
        return this.moduleGraphStore.secondFrame;
      },
      globalData(): GlobalData {
        return this.moduleGraphStore.globalData;
      },
      loading: {
        get() {
          return this.moduleGraphStore.loading;
        },
        set(value: boolean) {
          this.moduleGraphStore.loading = value;
        }
      },
      options() {
        return this.moduleGraphStore.panelDefaultOptions;
      },
      panelOptions() {
        return {
          config: this.options,
          headerTitle: "Event Log",
          contentSize: "1400 600",
          headerControls: {
            smallify: "remove",
            maximize: "remove",
            close: "remove"
          }
        };
      },
      perfData() {
        const result: {
          [key: number]: {
            start: number;
            end: number;
            value: number;
          };
        } = {};

        const gd = this.api === "CPU" ? this.globalData.frametime : this.globalData.frametime_gl;
        const lastFrame = gd.map(g => g.frame).at(-1);
        const events = this.rows.map(ev => ev.frame);
        events.forEach((ev, idx) => {
          if (ev === lastFrame) {
            return;
          }
          const next = idx + 1 > events.length ? events[idx] : events[idx + 1];
          const range = gd.filter(g => g.frame >= ev && g.frame < next);
          result[ev] = {
            start: ev,
            end: this.aggregation === "None" ? ev : next - 1,
            value: AGG_FUNCS[this.aggregation](ev, range)
          };
        });

        return result;
      },
      rows() {
        if (this.filter !== undefined) {
          return this.moduleGraphStore.events.filter(e => e.label.includes(this.filter!));
        } else {
          return this.moduleGraphStore.events as EventLogRow[];
        }
      },
      ssim() {
        return this.moduleGraphStore.ssim;
      }
    },
    watch: {
      currentEvent() {
        this.moduleGraphStore.loadSsim();
        this.updateTimes();
      },
      aggregation() {
        this.updateTimes();
      },
      api() {
        this.updateTimes();
      }
    },
    mounted() {
      document.querySelectorAll("#ssimTooltip").forEach(el => new Tooltip(el));
    },
    methods: {
      getRed(value: number) {
        const c = scaleSequential(interpolateRdBu);
        return `background-color: ${c(value)}; color: black;`;
      },
      scrollTo(event: "first" | "second") {
        const selector = event === "first" ? "tr[class='table-primary']" : "tr[class='table-secondary']";
        const elem: HTMLTableRowElement = document.querySelector(selector)!;
        elem.scrollIntoView({
          behavior: "smooth",
          block: "center"
        });
      },
      updateTimes() {
        this.targetTimes = [...this.defaultTimes];
        if (this.perfData[this.currentEvent.frame] !== undefined) {
          this.targetTimes.push(this.perfData[this.currentEvent.frame]!.value);
          this.targetTime = this.perfData[this.currentEvent.frame]!.value;
        }
      }
    }
  });
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions">
    <div id="eventlog">
      <table class="table table-striped table-hover table-sm align-middle">
        <thead class="table-dark">
          <tr>
            <th scope="col" class="col-frame">Frame</th>
            <th scope="col" class="col-label">
              Label
              <br />
              <div class="input-group">
                <input
                  v-model="filterInput"
                  class="form-control form-control-sm"
                  type="text"
                  placeholder="Filter by..."
                />
                <button class="btn btn-sm btn-secondary" type="button" @click="filter = filterInput">
                  <i class="bi bi-funnel-fill" />
                </button>
              </div>
            </th>
            <th scope="col" class="col-ssim">
              SSIM
              <i
                id="ssimTooltip"
                class="bi bi-question-circle"
                data-bs-toggle="tooltip"
                data-bs-title="Multi-scale Structural Similarity."
              />
              <br />
              <button class="btn btn-primary btn-sm" @click="moduleGraphStore.clearQueue()">Stop</button>
            </th>
            <th scope="col" class="col-time">
              Time (ms)
              <br />
              <div class="input-group">
                <select
                  id="targetTimeSelect"
                  v-model="targetTime"
                  class="form-select form-select-sm"
                  name="targetTimeSelect"
                >
                  <option v-for="t in targetTimes" :key="t" :value="t">
                    Target: {{ (t / 1000000).toFixed(2) }} ms
                  </option>
                </select>
                <div class="dropdown">
                  <button class="btn btn-sm btn-secondary dropdown-toggle" type="button" data-bs-toggle="dropdown">
                    <i class="bi bi-gear-fill" />
                  </button>
                  <div class="dropdown-menu">
                    <form>
                      <h6 class="dropdown-header">API</h6>
                      <div class="form-check ms-1" v-for="a in apis" :key="a">
                        <input class="form-check-input" type="radio" v-model="api" :value="a" :id="`check-${a}`" />
                        <label class="form-check-label" :for="`check-${a}`">{{ a }}</label>
                      </div>
                      <h6 class="dropdown-header">Frame Aggregation</h6>
                      <div class="form-check ms-1" v-for="agg in aggregations" :key="agg">
                        <input
                          class="form-check-input"
                          type="radio"
                          v-model="aggregation"
                          :value="agg"
                          :id="`check-${agg}`"
                        />
                        <label class="form-check-label" :for="`check-${agg}`">{{ agg }}</label>
                      </div>
                    </form>
                  </div>
                </div>
              </div>
            </th>
            <th scope="col" class="col-reference">
              Reference
              <br />
              <div v-if="currentEvent.frame" class="btn-group btn-group-sm">
                <button class="btn btn-primary btn-sm">Event {{ currentEvent.frame }}</button>
                <button class="btn btn-primary btn-sm" @click="scrollTo('first')">
                  <i class="bi bi-search" />
                </button>
              </div>
            </th>
            <th scope="col" class="col-compare">
              Compare to
              <br />
              <div v-if="secondEvent.frame" class="btn-group btn-group-sm">
                <button class="btn btn-secondary btn-sm">Event {{ secondEvent.frame }}</button>
                <button class="btn btn-secondary btn-sm" @click="scrollTo('second')">
                  <i class="bi bi-search" />
                </button>
                <button class="btn btn-secondary btn-sm" @click="moduleGraphStore.deselectSecond()">
                  <i class="bi bi-x-circle" />
                </button>
              </div>
            </th>
          </tr>
        </thead>
        <tbody class="table-group-divider">
          <tr
            v-for="event in rows"
            :key="event.frame"
            :class="{
              'table-primary': currentEvent.frame === event.frame,
              'table-secondary': secondEvent.frame === event.frame
            }"
          >
            <td>{{ event.frame }}</td>
            <td>
              <span v-if="event.label.split(eventDelimiter).length === 1">
                {{ event.label.replaceAll(labelDelimiter, " ") }}
              </span>
              <details v-if="event.label.split(eventDelimiter).length > 1">
                <summary>
                  {{ event.label.split(eventDelimiter)[0].split(labelDelimiter)[0] }} and
                  {{ event.label.split(eventDelimiter).length - 1 }} other change(s):
                </summary>
                <table class="table table-striped table-hover table-sm table-responsive">
                  <thead>
                    <tr>
                      <th scope="col">parent</th>
                      <th scope="col">name</th>
                      <th scope="col">comment</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="label in event.label.split(eventDelimiter)" :key="label">
                      <td v-for="text in label.split(labelDelimiter)" :key="`${label}-${text}`">
                        {{ text }}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </details>
            </td>
            <td class="w-150 p-0">
              <div class="progress">
                <div
                  v-if="ssim[event.frame]"
                  class="progress-bar"
                  :style="`width: ${ssim[event.frame] * 100}%`"
                  :title="`MS-SSIM: ${ssim[event.frame].toFixed(3)}`"
                >
                  {{ ssim[event.frame].toFixed(3) }}
                </div>
              </div>
            </td>
            <td class="w-150 p-0">
              <DivergentBar
                v-if="perfData[event.frame]"
                :value="perfData[event.frame].value"
                :start="perfData[event.frame].start"
                :end="perfData[event.frame].end"
                :target="targetTime"
              />
            </td>
            <td>
              <button type="button" class="btn btn-primary btn-sm" @click="moduleGraphStore.loadFrame(event.frame)">
                Load
              </button>
            </td>
            <td>
              <button
                type="button"
                class="btn btn-secondary btn-sm"
                :disabled="
                  !currentEvent.frame || currentEvent.frame === event.frame || secondEvent.frame === event.frame
                "
                @click="moduleGraphStore.loadDiff(currentFrame, event.frame)"
              >
                Compare
              </button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </JsPanel>
</template>

<style lang="scss" scoped>
  #eventlog {
    font-size: 0.8rem;
  }

  th {
    vertical-align: top;
  }

  th.col-frame {
    width: 50px;
  }

  th.col-label {
    width: auto;
  }

  th.col-ssim {
    width: 150px;
  }

  th.col-time {
    width: 200px;
    .dropdown-menu {
      font-weight: normal;
    }
  }

  th.col-reference {
    width: 150px;
  }

  th.col-compare {
    width: 150px;
  }

  thead {
    position: sticky;
    top: 0;
    z-index: 4;
  }

  td {
    height: 2rem;
  }
</style>
