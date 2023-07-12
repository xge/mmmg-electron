<script lang="ts">
  import {Tooltip} from "bootstrap";
  import {interpolateRdBu, scaleSequential} from "d3";
  import {defineComponent} from "vue";
  import type {EventRow, GlobalData} from "@types";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import DivergentBar from "./DivergentBar.vue";
  import JsPanel from "./JsPanel.vue";

  const LABEL_DELIMITER = "^";
  const EVENT_DELIMITER = "|";

  type EventLogRow = EventRow & {
    ssim?: number;
  };

  export default defineComponent({
    components: {DivergentBar, JsPanel},
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      eventDelimiter: EVENT_DELIMITER,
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
          [key: number]: number;
        } = {};
        this.globalData.frametime.forEach(ft => {
          const k = ft.frame;
          const v = ft.total_time;
          result[k] = v;
        });
        return result;
      },
      rows() {
        return this.moduleGraphStore.events as EventLogRow[];
      },
      ssim() {
        return this.moduleGraphStore.ssim;
      }
    },
    watch: {
      currentEvent() {
        this.moduleGraphStore.loadSsim();
        this.targetTimes = [...this.defaultTimes, this.perfData[this.currentEvent.frame]];
        this.targetTime = this.perfData[this.currentEvent.frame];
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
            <th>Frame</th>
            <th>Label</th>
            <th scope="col" class="w-150">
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
            <th scope="col" class="w-150">
              Time (ms)
              <br />
              <form>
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
              </form>
            </th>
            <th scope="col">
              Reference
              <br />
              <div v-if="currentEvent.frame" class="btn-group btn-group-sm">
                <button class="btn btn-primary btn-sm">Event {{ currentEvent.frame }}</button>
                <button class="btn btn-primary btn-sm" @click="scrollTo('first')">
                  <i class="bi bi-search" />
                </button>
              </div>
            </th>
            <th scope="col">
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
              <DivergentBar v-if="perfData[event.frame]" :value="perfData[event.frame]" :target="targetTime" />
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

  .w-150 {
    width: 150px;
  }

  th {
    vertical-align: top;
  }

  thead {
    position: sticky;
    top: 0;
    z-index: 4;
  }

  tr {
    height: 2rem;
  }
</style>
