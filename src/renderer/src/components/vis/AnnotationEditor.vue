<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {IJSPanelOptions} from "jspanel4";
  import {computed} from "vue";
  import JsPanel from "./JsPanel.vue";

  const moduleGraphStore = useModuleGraphStore();

  const annotations = computed({
    get() {
      return moduleGraphStore.annotations;
    },
    set(value) {
      moduleGraphStore.annotations = value;
    }
  });

  const frames = computed(() => {
    return Array.from(new Set(moduleGraphStore.globalData.frametime.map(f => f.frame)));
  });

  const panelOptions = computed<IJSPanelOptions>(() => {
    return {
      config: moduleGraphStore.panelDefaultOptions,
      headerTitle: "Annotation Editor",
      setStatus: "minimized",
      headerControls: {
        smallify: "remove",
        maximize: "remove",
        close: "remove"
      }
    };
  });

  function addRange(track: string): void {
    const t = annotations.value.tracks.find(t => t.name === track)!;
    const r = t.ranges.at(-1);
    if (r) {
      const start = r.end + 1;
      const nextEvent = moduleGraphStore.findNextEventForFrame(r.end + 1);
      const end = nextEvent ? nextEvent : start + 1;
      t.ranges.push({start: start, end: end, label: r.label});
    } else {
      t.ranges.push({start: 1000, end: 2000, label: "New Frame Range"});
    }
  }

  function addTrack(): void {
    annotations.value.tracks.push({
      name: "New Annotation Track",
      color: "#28548c",
      ranges: []
    });
  }
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions">
    <div id="annot-accordion" class="accordion accordion-flush mb-3">
      <div v-for="(track, idx) in annotations.tracks" :key="idx" class="accordion-item">
        <h2 class="accordion-header">
          <button
            class="accordion-button collapsed"
            type="button"
            data-bs-toggle="collapse"
            :data-bs-target="`#collapse-${idx}`"
          >
            {{ track.name }}
          </button>
        </h2>
        <div :id="`collapse-${idx}`" class="accordion-collapse collapse" data-bs-parent="#annot-accordion">
          <div class="accordion-body">
            <form>
              <div class="row mb-3">
                <label :for="`name-${idx}`" class="col-sm-2 col-form-label">Name</label>
                <div class="col-sm-10">
                  <input :id="`name-${idx}`" v-model.lazy="track.name" type="text" class="form-control" />
                </div>
              </div>
              <div class="row mb-3">
                <label :for="`color-${idx}`" class="col-sm-2 col-form-label">Color</label>
                <div class="col-sm-10">
                  <input
                    :id="`color-${idx}`"
                    v-model.lazy="track.color"
                    class="form-control form-control-color"
                    type="color"
                  />
                </div>
              </div>
              <div class="row mb-3">
                <div class="col-sm-2">Delete?</div>
                <div class="col-sm-10">
                  <button class="btn btn-danger" type="button" @click="annotations.tracks.splice(idx, 1)">
                    <b class="bi bi-trash" />
                    Delete
                  </button>
                </div>
              </div>
            </form>
            <table class="table table-borderless table-sm">
              <thead>
                <tr>
                  <th scope="col">Label</th>
                  <th scope="col">Start</th>
                  <th scope="col">End</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(range, i) in track.ranges" :key="`${range.start}-${range.end}`">
                  <td>
                    <input v-model.lazy="range.label" type="text" class="form-control" />
                  </td>
                  <td>
                    <input v-model.lazy="range.start" type="number" class="form-control" min="1" :max="range.end - 1" />
                  </td>
                  <td>
                    <input
                      v-model.lazy="range.end"
                      type="number"
                      class="form-control"
                      :min="range.start + 1"
                      :max="frames.at(-1)"
                    />
                  </td>
                  <td>
                    <button class="btn btn-danger" type="button" @click="track.ranges.splice(i, 1)">
                      <b class="bi bi-trash" />
                    </button>
                  </td>
                </tr>
              </tbody>
            </table>
            <button class="btn btn-secondary" type="button" @click="addRange(track.name)">Add Frame Range</button>
          </div>
        </div>
      </div>
    </div>
    <div class="p-3 mb-3">
      <button class="btn btn-secondary" type="button" @click="addTrack()">Add Annotation Track</button>
    </div>
  </JsPanel>
</template>
