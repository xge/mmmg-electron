<script lang="ts">
import {defineComponent} from "vue";
import {useModuleGraphStore} from "@/stores/modulegraph";
import {interpolateRdBu, scaleSequential} from "d3";
import {Tooltip} from "bootstrap";
import DivergentBar from "@/components/DivergentBar.vue";

type EventRow = {
  frame: number;
  label: string;
  ssim?: number;
};

export default defineComponent({
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    return {moduleGraphStore};
  },
  data: () => ({
    filteredRows: [] as EventRow[],
    filterByLabel: "",
    filterByFrame: "",
    ssimCache: {} as {
      [key: string]: number;
    },
    targetTime: 33.33,
    targetTimes: [8.33, 16.67, 33.33, 100]
  }),
  components: {DivergentBar},
  computed: {
    currentEvent() {
      return this.moduleGraphStore.currentEvent;
    },
    globalData() {
      return this.moduleGraphStore.globalData;
    },
    perfData() {
      const result: {
        [key: number]: number;
      } = {};
      Object.keys(this.globalData.frametime).forEach(key => {
        const k = this.globalData.frametime[key].frame;
        const v = this.globalData.frametime[key].total_time;
        result[k] = v;
      });
      return result;
    },
    rows() {
      const events = [];
      for (const key in this.moduleGraphStore.events) {
        const event: EventRow = this.moduleGraphStore.events[key];
        events.push(event);
      }
      return events;
    },
    ssim() {
      return this.moduleGraphStore.ssim;
    }
  },
  mounted() {
    document.querySelectorAll("#ssimTooltip").forEach(el => new Tooltip(el));
  },
  watch: {
    currentEvent() {
      this.moduleGraphStore.loadSsim();
    },
    filterByLabel() {
      this.filteredRows = this.rows.filter(e => e.label.includes(this.filterByLabel));
    },
    rows() {
      this.filteredRows = this.rows;
    }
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
  <div id="eventlog">
    <table class="table table-striped table-hover table-sm align-middle">
      <thead class="table-dark">
        <tr>
          <th>Frame</th>
          <th>
            Label
            <br />
            <input
              type="text"
              name="filterByLabel"
              id="filterByLabel"
              placeholder="Filter by Label"
              v-model="filterByLabel"
              class="form-control form-control-sm"
            />
          </th>
          <th scope="col" class="w-150">
            SSIM
            <i
              id="ssimTooltip"
              class="bi bi-question-circle"
              data-bs-toggle="tooltip"
              data-bs-title="Multi-scale Structural Similarity."
            ></i>
            <br />
            <button class="btn btn-primary btn-sm" @click="moduleGraphStore.clearQueue()">Stop</button>
          </th>
          <th scope="col" class="w-150">
            Time (ms)
            <br />
            <form>
              <select
                v-model="targetTime"
                class="form-select form-select-sm"
                id="targetTimeSelect"
                name="targetTimeSelect"
              >
                <option v-for="t in targetTimes" :value="t" :key="t">Target: {{ t }} ms</option>
              </select>
            </form>
          </th>
          <th scope="col">
            Reference
            <br />
            <div class="btn-group btn-grou-sm" v-if="moduleGraphStore.currentEvent.frame">
              <button class="btn btn-primary btn-sm">Event {{ moduleGraphStore.currentEvent.frame }}</button>
              <button class="btn btn-primary btn-sm" @click="scrollTo('first')"><i class="bi bi-search"></i></button>
            </div>
          </th>
          <th scope="col">
            Compare to
            <br />
            <div class="btn-group btn-grou-sm" v-if="moduleGraphStore.secondEvent.frame">
              <button class="btn btn-secondary btn-sm">Event {{ moduleGraphStore.secondEvent.frame }}</button>
              <button class="btn btn-secondary btn-sm" @click="scrollTo('second')">
                <i class="bi bi-search"></i>
              </button>
              <button class="btn btn-secondary btn-sm" @click="moduleGraphStore.deselectSecond()">
                <i class="bi bi-x-circle"></i>
              </button>
            </div>
          </th>
        </tr>
      </thead>
      <tbody class="table-group-divider">
        <tr
          v-for="event in filteredRows"
          :key="event.frame"
          :class="{
            'table-primary': moduleGraphStore.currentEvent.frame === event.frame,
            'table-secondary': moduleGraphStore.secondEvent.frame === event.frame
          }"
        >
          <td>{{ event.frame }}</td>
          <td>{{ event.label.split("|")[0].substring(0, 75) }} [...]</td>
          <td class="w-150 p-0">
            <div class="progress">
              <div class="progress-bar" :style="`width: ${ssim[event.frame] * 100}%`" v-if="ssim[event.frame]">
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
                !moduleGraphStore.currentEvent.frame ||
                moduleGraphStore.currentEvent.frame === event.frame ||
                moduleGraphStore.secondEvent.frame === event.frame
              "
              @click="moduleGraphStore.loadDiff(moduleGraphStore.currentFrame, event.frame)"
            >
              Compare
            </button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style lang="scss" scoped>
#eventlog {
  height: 250px;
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
