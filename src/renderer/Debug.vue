<script lang="ts">
import {defineComponent} from "vue";
import VueJsonPretty from "vue-json-pretty";
import "vue-json-pretty/lib/styles.css";
import type {EventRow, Call, GlobalResult} from "../main/workers/logparser";

export default defineComponent({
  data: () => ({
    first: "",
    firstb64: "",
    second: "",
    secondb64: "",
    graph: {},
    ssimResult: {
      first: "",
      second: "",
      result: 0.0
    },
    ssimIsCalculating: false,
    parsing: false,
    global_log: {
      global: {frametime: [], frametime_gl: []},
      events: [] as EventRow[],
      max_val: 0.0
    } as GlobalResult,
    events: [] as EventRow[],
    perf_log: [] as Call[]
  }),
  components: {VueJsonPretty},
  created() {},
  methods: {
    async selectImage(slot: "first" | "second") {
      const result = await window.electronAPI.openImage();
      if (slot === "first") {
        this.first = result.path;
        this.firstb64 = `data:image/png;base64,${result.b64}`;
      } else if (slot === "second") {
        this.second = result.path;
        this.secondb64 = `data:image/png;base64,${result.b64}`;
      }
    },
    selectLog() {
      // window;
    },
    getSsim() {
      this.ssimIsCalculating = true;
      window.electronAPI
        .ssim(this.first, this.second)
        .then(result => {
          this.ssimResult = result;
          this.ssimIsCalculating = false;
        })
        .catch(err => {
          console.error(err);
        });
    },
    async getGraph() {
      this.graph = await window.electronAPI.openGraph(this.first);
    },
    async getLog() {
      this.parsing = true;
      const rows = await window.electronAPI.openLog();
      this.global_log = rows.global_log;
      console.table(rows.global_log.global.frametime[0]);
      console.table(rows.global_log.global.frametime_gl[0]);
      this.events = rows.events;
      console.table(rows.events[0]);
      this.perf_log = rows.perf_log;
      console.table(rows.perf_log[0]);
      this.parsing = false;
    }
  }
});
</script>

<template>
  <div class="container">
    <div class="img-container">
      <div class="img" @click="selectImage('first')">
        <img :src="firstb64" />
      </div>
      <div class="img" @click="selectImage('second')">
        <img :src="secondb64" />
      </div>
    </div>
    <div class="ssim-container">
      <button @click="getSsim()" :disabled="first.length === 0 || second.length === 0">SSIM()</button>
      <br />
      <span v-if="ssimIsCalculating">Calculating</span>
      {{ ssimResult }}
    </div>
    <div class="graph-container">
      <button @click="getGraph()" :disabled="first.length === 0">Graph for IMAGE_1</button>
      <br />
      <vue-json-pretty :data="graph" :height="5" />
    </div>
    <div class="log-container">
      <button @click="getLog()">Load Performance log</button>
      <p>
        Parse status:
        <span v-if="parsing">Working</span>
        <span v-if="!parsing">Idling</span>
      </p>
      <p>
        Global Log contains {{ global_log.global.frametime.length }}
        <code>frametime</code>
        and {{ global_log.global.frametime_gl.length }}
        <code>frametime_gl</code>
        .
        <br />
        CSV File contains {{ events.length }} events.
        <br />
        Performance Log contains {{ perf_log.length }} entries.
      </p>
    </div>
  </div>
</template>

<style scoped>
.container {
  width: 1300px;
  margin: 0 auto;
}
.img-container {
  display: flex;
  justify-content: space-between;
}
.img {
  border: 1px solid gray;
  min-width: 640px;
  min-height: 360px;
}

.img > img {
  width: 640px;
}
</style>
