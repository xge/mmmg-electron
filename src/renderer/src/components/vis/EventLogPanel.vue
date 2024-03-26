<script lang="ts">
  import {max, mean, median, min} from "d3";
  import type {IJSPanelOptions} from "jspanel4";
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
</script>

<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {EventRow, GlobalResultRow} from "@types";
  import {Tooltip} from "bootstrap";
  import {computed, onMounted, ref, watch, nextTick} from "vue";
  import DivergentBar from "./DivergentBar.vue";
  import JsPanel from "./JsPanel.vue";

  const LABEL_DELIMITER = "^";
  const EVENT_DELIMITER = "|";

  type API = "CPU" | "GPU";
  type AGG_FUNC = "None" | "min" | "max" | "median" | "avg";

  type EventLogRow = EventRow & {
    ssim?: number;
  };

  const moduleGraphStore = useModuleGraphStore();
  const aggregation = ref<AGG_FUNC>("None");
  const aggregations = ref<AGG_FUNC[]>(["None", "min", "median", "avg", "max"]);
  const api = ref<API>("CPU");
  const apis = ref<API[]>(["CPU", "GPU"]);
  const filter = ref<string>();
  const filterInput = ref<string>();
  const targetTime = ref(33.33 * 1000000);
  const targetTimes = ref([8.33 * 1000000, 16.67 * 1000000, 33.33 * 1000000, 100 * 1000000]);
  const defaultTimes = ref([8.33 * 1000000, 16.67 * 1000000, 33.33 * 1000000, 100 * 1000000]);
  const currentEvent = computed(() => moduleGraphStore.currentEvent);
  const currentFrame = computed(() => moduleGraphStore.currentFrame);
  const secondFrame = computed(() => moduleGraphStore.secondFrame);
  const secondEvent = computed(() => moduleGraphStore.secondEvent);
  const globalData = computed(() => moduleGraphStore.globalData);
  const options = computed(() => moduleGraphStore.panelDefaultOptions);
  const panelOptions = computed<IJSPanelOptions>(() => ({
    config: options.value,
    headerTitle: "Event Log",
    contentSize: "1400 600",
    setStatus: "minimized",
    headerControls: {
      smallify: "remove",
      maximize: "remove",
      close: "remove"
    }
  }));
  const perfData = computed(() => {
    const result: {
      [key: number]: {
        start: number;
        end: number;
        value: number;
      };
    } = {};

    const gd = api.value === "CPU" ? globalData.value.frametime : globalData.value.frametime_gl;
    const lastFrame = gd.map(g => g.frame).at(-1);
    const events = rows.value.map(ev => ev.frame);
    events.forEach((ev, idx) => {
      if (ev === lastFrame) {
        return;
      }
      const next = idx + 1 > events.length ? events[idx] : events[idx + 1];
      const range = gd.filter(g => g.frame >= ev && g.frame < next);
      result[ev] = {
        start: ev,
        end: aggregation.value === "None" ? ev : next - 1,
        value: AGG_FUNCS[aggregation.value](ev, range)
      };
    });

    return result;
  });
  const rows = computed(() => {
    if (filter.value !== undefined) {
      const re = filter.value.length > 0 ? new RegExp(filter.value, "gi") : new RegExp(".*");
      return moduleGraphStore.events.filter(e => re.test(e.label));
    } else {
      return moduleGraphStore.events as EventLogRow[];
    }
  });
  const ssim = computed(() => moduleGraphStore.ssim);

  onMounted(() => {
    document.querySelectorAll("#ssimTooltip").forEach(el => new Tooltip(el));
  });

  function scrollTo(event: "first" | "second"): void {
    const selector = event === "first" ? "tr[class='table-primary']" : "tr[class='table-secondary']";
    const elem: HTMLTableRowElement = document.querySelector(selector)!;
    elem.scrollIntoView({
      behavior: "smooth",
      block: "center"
    });
  }
  function updateTimes(): void {
    targetTimes.value = [...defaultTimes.value];
    if (perfData.value[currentEvent.value.frame] !== undefined) {
      targetTimes.value.push(perfData.value[currentEvent.value.frame]!.value);
      targetTime.value = perfData.value[currentEvent.value.frame]!.value;
    }
  }

  function handleClickFirstSlot(frame): void {
    moduleGraphStore.loadFrame(frame);
    if (secondFrame.value > -1) {
      moduleGraphStore.loadDiff(frame, secondFrame.value);
    }
  }

  watch(aggregation, updateTimes);
  watch(api, updateTimes);
  watch(currentEvent, async () => {
    moduleGraphStore.loadSsim();
    updateTimes();
    await nextTick();
    scrollTo("first");
  });
  watch(secondEvent, async () => {
    await nextTick();
    scrollTo("second");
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
                      <div v-for="a in apis" :key="a" class="form-check ms-1">
                        <input :id="`check-${a}`" v-model="api" class="form-check-input" type="radio" :value="a" />
                        <label class="form-check-label" :for="`check-${a}`">{{ a }}</label>
                      </div>
                      <h6 class="dropdown-header">Frame Aggregation</h6>
                      <div v-for="agg in aggregations" :key="agg" class="form-check ms-1">
                        <input
                          :id="`check-${agg}`"
                          v-model="aggregation"
                          class="form-check-input"
                          type="radio"
                          :value="agg"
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
                <button class="btn btn-primary btn-sm" type="button">Event {{ currentEvent.frame }}</button>
                <button class="btn btn-primary btn-sm" type="button" @click="scrollTo('first')">
                  <i class="bi bi-search" />
                </button>
              </div>
            </th>
            <th scope="col" class="col-compare">
              Compare to
              <br />
              <div v-if="secondEvent.frame" class="btn-group btn-group-sm">
                <button class="btn btn-secondary btn-sm" type="button">Event {{ secondEvent.frame }}</button>
                <button class="btn btn-secondary btn-sm" type="button" @click="scrollTo('second')">
                  <i class="bi bi-search" />
                </button>
                <button class="btn btn-secondary btn-sm" type="button" @click="moduleGraphStore.deselectSecond()">
                  <i class="bi bi-trash" />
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
              <span v-if="event.label.split(EVENT_DELIMITER).length === 1">
                {{ event.label.replaceAll(LABEL_DELIMITER, " ") }}
              </span>
              <details v-if="event.label.split(EVENT_DELIMITER).length > 1">
                <summary>
                  {{ event.label.split(LABEL_DELIMITER)[0].split(LABEL_DELIMITER)[0] }} and
                  {{ event.label.split(EVENT_DELIMITER).length - 1 }} other change(s):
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
                    <tr v-for="label in event.label.split(EVENT_DELIMITER)" :key="label">
                      <td v-for="text in label.split(LABEL_DELIMITER)" :key="`${label}-${text}`">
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
              <button type="button" class="btn btn-primary btn-sm" @click="handleClickFirstSlot(event.frame)">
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
  @use "sass:color";

  #eventlog {
    font-size: 0.8rem;
  }

  th {
    vertical-align: top;
    background-color: color.scale(rgb(45, 94, 159), $lightness: -66%);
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
