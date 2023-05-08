<script lang="ts">
import {defineComponent} from "vue";

export default defineComponent({
  name: "DatasetPicker",
  data: () => ({
    path: "",
    perf_log_headers: false,
    perf_log_st_check: false,
    sane: false,
    screenshots_check: false
  }),
  methods: {
    chooseDataDir(event: Event) {
      event.preventDefault();
      window.electron.openDataDir().then(async path => {
        this.path = path;
        console.log(path);
        const result = await window.electron.checkDir(path);
        this.perf_log_st_check = result.perf_log_st_check;
        this.perf_log_headers = result.perf_log_headers;
        this.screenshots_check = result.screenshots_check;
        this.sane = this.perf_log_st_check && this.perf_log_headers && this.screenshots_check;
      });
    }
  }
});
</script>

<template>
  <div class="container">
    <div class="row">
      <div class="col">
        <h1>Data directory setup</h1>
      </div>
    </div>
    <form action="#" @submit="chooseDataDir" class="row mb-4">
      <div class="col">
        <input
          type="text"
          class="form-control"
          id="datadirinput"
          placeholder="Data Directory (has to include annotated performance log and all of the screenshots)"
          :value="path"
          disabled
        />
      </div>
      <div class="col">
        <button type="submit" class="btn btn-primary">Choose</button>
      </div>
    </form>
    <div class="row mb-4">
      <div class="col">
        <h2>Sanity Check</h2>
        <div v-if="path.length === 0">No directory chosen.</div>
        <div v-if="path.length > 0">
          Directory contains performance log: {{ perf_log_st_check }}.
          <br />
          Performance log contains necessary columns: {{ perf_log_headers }}.
          <br />
          Directory contains screenshots: {{ screenshots_check }}.
          <br />
        </div>
        <hr />
      </div>
    </div>
    <div class="row">
      <div class="col">
        <p>In case all sanity checks pass, the button will turn green.</p>
        <router-link
          :to="sane ? '/vis' : '/'"
          tag="button"
          :disabled="!sane"
          :class="sane ? 'btn btn-success' : 'btn btn-danger'"
        >
          Open Visualization
        </router-link>
      </div>
    </div>
  </div>
</template>

<style scoped></style>
