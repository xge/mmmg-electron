<script setup lang="ts">
  import {Collapse, Modal, Tooltip} from "bootstrap";
  import {computed, onMounted, ref} from "vue";
  import {useRouter} from "vue-router";
  import {useModuleGraphStore} from "../../stores/modulegraph";
  import FullscreenSpinner from "../FullscreenSpinner.vue";

  const moduleGraphStore = useModuleGraphStore();
  const router = useRouter();

  const error = ref("");
  const perf_log_headers = ref(false);
  const perf_log_st_check = ref(false);
  const sane = ref(false);
  const screenshots_check = ref(false);
  const datadir = computed({
    get() {
      return moduleGraphStore.datadir;
    },
    set(value: string) {
      moduleGraphStore.datadir = value;
    }
  });

  const loading = computed({
    get() {
      return moduleGraphStore.loading;
    },
    set(value: boolean) {
      moduleGraphStore.loading = value;
    }
  });

  function chooseDataDir(event: Event): void {
    event.preventDefault();
    window.api.openDataDir().then(async path => {
      datadir.value = path;
      console.log(path);
      const result = await window.api.checkDir(path);
      perf_log_st_check.value = result.perf_log_st_check;
      perf_log_headers.value = result.perf_log_headers;
      screenshots_check.value = result.screenshots_check;
      sane.value = result.perf_log_st_check && result.perf_log_headers && result.screenshots_check;
    });
  }

  function save(): void {
    window.api.saveTransformerScript("add_selftime.py");
  }

  function loadData(): void {
    loading.value = true;
    window.api
      .loadData(datadir.value)
      .then(() => {
        loading.value = false;
        router.push("/vis");
      })
      .catch(reason => {
        loading.value = false;
        error.value = reason;
        new Modal(".modal", {backdrop: "static"}).show();
      });
  }

  onMounted(() => {
    moduleGraphStore.$reset();
    document.querySelectorAll(".collapse").forEach(el => new Collapse(el));
    document.querySelectorAll(".tt").forEach(el => new Tooltip(el));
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
          id="datadirinput"
          type="text"
          class="form-control"
          placeholder="Data Directory (has to include annotated performance log and all of the screenshots)"
          :value="datadir"
          disabled
        />
      </div>
      <div class="col">
        <button type="button" class="btn btn-primary" @click="chooseDataDir">Choose</button>
        <button type="button" class="btn btn-link" data-bs-toggle="collapse" data-bs-target="#collapseInfo">
          <i
            class="bi bi-question-circle tt"
            data-bs-toggle="tooltip"
            data-bs-title="Click to show directory requirements."
          />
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
                <i class="bi bi-save" />
                add_selftime.py
              </a>
              and then edit the script to replace the hardcoded file paths to point to your MegaMol performance log.
            </p>
            <p>
              Resulting csv file should contain the following headers:
              <code>
                'frame';'type';'parent';'name';'comment';'global_index';'frame_index';'api';'start';'total_time';'self_time'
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
            <i class="bi bi-question-circle tt" />
          </button>
        </h2>
        <div v-if="datadir.length === 0">No directory chosen.</div>
        <div v-if="datadir.length > 0">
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
    id="staticBackdrop"
    class="modal fade"
    data-bs-backdrop="static"
    data-bs-keyboard="false"
    tabindex="-1"
    aria-labelledby="staticBackdropLabel"
    aria-hidden="true"
  >
    <div class="modal-dialog">
      <div class="modal-content">
        <div class="modal-header">
          <h1 id="staticBackdropLabel" class="modal-title fs-5">Something went wrong!</h1>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close" />
        </div>
        <div class="modal-body">
          <div class="alert alert-danger">
            {{ error }}
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">I see</button>
        </div>
      </div>
    </div>
  </div>
</template>
