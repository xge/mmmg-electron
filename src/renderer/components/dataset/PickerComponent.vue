<script lang="ts">
  import {Collapse, Modal, Tooltip} from "bootstrap";
  import {defineComponent} from "vue";
  import {useModuleGraphStore} from "../../stores/modulegraph";
  import FullscreenSpinner from "../FullscreenSpinner.vue";

  export default defineComponent({
    name: "PickerComponent",
    components: {FullscreenSpinner},
    data: () => ({
      dataLoaded: false,
      error: "",
      path: "",
      perf_log_headers: false,
      perf_log_st_check: false,
      sane: false,
      screenshots_check: false
    }),
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    computed: {
      loading: {
        get() {
          return this.moduleGraphStore.loading;
        },
        set(value: boolean) {
          this.moduleGraphStore.loading = value;
        }
      }
    },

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
      },
      save() {
        window.electron.saveFile("add_selftime.py");
      },
      loadData() {
        this.loading = true;
        window.electron
          .loadData(this.path)
          .then(() => {
            this.loading = false;
            this.$router.push("/vis");
          })
          .catch(reason => {
            this.loading = false;
            this.error = reason;
            new Modal(".modal", {backdrop: "static"}).show();
          });
      }
    },
    mounted() {
      document.querySelectorAll(".collapse").forEach(el => new Collapse(el));
      document.querySelectorAll(".tt").forEach(el => new Tooltip(el));
    }
  });
</script>

<template>
  <fullscreen-spinner :show="loading" />
  <div class="container">
    <div class="row mt-4">
      <div class="col">
        <h1>Data directory setup</h1>
      </div>
    </div>
    <div class="row mb-4">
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
        <button type="button" @click="chooseDataDir" class="btn btn-primary">Choose</button>
        <button type="button" class="btn btn-link" data-bs-toggle="collapse" data-bs-target="#collapseInfo">
          <i
            class="bi bi-question-circle tt"
            data-bs-toggle="tooltip"
            data-bs-title="Click to show directory requirements."
          ></i>
        </button>
      </div>
    </div>

    <div class="row mb-4">
      <div class="col">
        <div id="collapseInfo" class="collapse show">
          <div class="alert alert-info">
            <h2>Data Directory Requirements</h2>
            <p>
              Setup a Python 3.10 environment that has
              <code>pandas</code>
              and
              <code>tqdm</code>
              installed. Download the necessary Python script to transform a raw MegaMol profiling log:
              <a href="#" @click="save">
                <i class="bi bi-save"></i>
                add_selftime.py
              </a>
              and then edit the script to replace the hardcoded file paths to point to your MegaMol performance log.
            </p>
            <p>
              Resulting csv file should contain the following headers:
              <code>
                'frame';'type';'parent';'name';'comment';'global_index';'frame_index';'api';'start';'total_time';'self_time';'self_time_scaled;'total_time_scaled''
              </code>
            </p>
            <p>
              Resulting filename needs to end with
              <code>_st.csv</code>
            </p>
            <p>
              Directory containing the transformed files needs to also include all screenshots, named as
              <code>$EVENT.png</code>
              , where
              <em>$EVENT</em>
              is the frame number the event occured as an Integer. Example:
              <code>1337.png</code>
              .
            </p>
          </div>
        </div>
      </div>
    </div>
    <div class="row mb-4">
      <div class="col">
        <h2>
          Sanity Check
          <button type="button" class="btn btn-link" data-bs-toggle="collapse" data-bs-target="#collapseInfo">
            <i class="bi bi-question-circle tt"></i>
          </button>
        </h2>
        <div v-if="path.length === 0">No directory chosen.</div>
        <div v-if="path.length > 0">
          <div v-if="perf_log_st_check" class="alert alert-success">Directory contains performance log.</div>
          <div v-if="!perf_log_st_check" class="alert alert-danger">
            Directory does not contain a file that ends with
            <code>_st.csv</code>
            .
          </div>
          <div v-if="perf_log_headers" class="alert alert-success">Performance log contains necessary columns.</div>
          <div v-if="perf_log_st_check && !perf_log_headers" class="alert alert-danger">
            Performance log does not contain necessary columns:
            <code>
              'frame';'type';'parent';'name';'comment';'global_index';'frame_index';'api';'start';'total_time';'self_time'
            </code>
          </div>
          <div v-if="screenshots_check" class="alert alert-success">Directory contains screenshots.</div>
          <div v-if="!screenshots_check" class="alert alert-danger">Directory does not contain screenshots.</div>
        </div>
      </div>
    </div>
    <div class="row">
      <div class="col">
        <button type="button" :class="sane ? 'btn btn-success' : 'btn btn-danger'" :disabled="!sane" @click="loadData">
          Load Data
        </button>
      </div>
    </div>
  </div>
  <div
    class="modal fade"
    id="staticBackdrop"
    data-bs-backdrop="static"
    data-bs-keyboard="false"
    tabindex="-1"
    aria-labelledby="staticBackdropLabel"
    aria-hidden="true"
  >
    <div class="modal-dialog">
      <div class="modal-content">
        <div class="modal-header">
          <h1 class="modal-title fs-5" id="staticBackdropLabel">Something went wrong!</h1>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
        </div>
        <div class="modal-body">
          <div class="alert alert-danger">{{ error }}</div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">I see</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped></style>
