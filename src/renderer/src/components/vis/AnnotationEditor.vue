<script lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {defineComponent} from "vue";
  import JsPanel from "./JsPanel.vue";

  export default defineComponent({
    components: {JsPanel},
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({}),
    computed: {
      annotations: {
        get() {
          return this.moduleGraphStore.annotations;
        },
        set(value) {
          this.moduleGraphStore.setAnnotations(value);
        }
      },
      frames() {
        return Array.from(new Set(this.globalData.frametime.map(f => f.frame)));
      },
      globalData() {
        return this.moduleGraphStore.globalData;
      },
      options() {
        return this.moduleGraphStore.panelDefaultOptions;
      },
      panelOptions() {
        return {
          config: this.options,
          headerTitle: "Annotation Editor",
          setStatus: "minimized",
          headerControls: {
            smallify: "remove",
            maximize: "remove",
            close: "remove"
          }
        };
      }
    },
    methods: {
      addRange(track: string) {
        const t = this.annotations.tracks.find(t => t.name === track)!;
        const r = t.ranges.at(-1);
        if (r) {
          const start = r.end + 1;
          const nextEvent = this.moduleGraphStore.findNextEventForFrame(r.end + 1);
          const end = nextEvent ? nextEvent : start + 1;
          t.ranges.push({start: start, end: end, label: r.label});
        } else {
          t.ranges.push({start: 1000, end: 2000, label: "New Frame Range"});
        }
      },
      addTrack() {
        this.annotations.tracks.push({
          name: "New Annotation Track",
          color: "#28548c",
          ranges: []
        });
      }
    }
  });
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions">
    <div id="annot-accordion" class="accordion accordion-flush mb-3">
      <div class="accordion-item" v-for="(track, idx) in annotations.tracks" :key="idx">
        <h2 class="accordion-header">
          <button class="accordion-button" type="button" data-bs-toggle="collapse" :data-bs-target="`#collapse-${idx}`">
            {{ track.name }}
          </button>
        </h2>
        <div :id="`collapse-${idx}`" class="accordion-collapse collapse" data-bs-parent="#annot-accordion">
          <div class="accordion-body">
            <form>
              <div class="row mb-3">
                <label :for="`name-${idx}`" class="col-sm-2 col-form-label">Name</label>
                <div class="col-sm-10">
                  <input :id="`name-${idx}`" type="text" class="form-control" v-model.lazy="track.name" />
                </div>
              </div>
              <div class="row mb-3">
                <label :for="`color-${idx}`" class="col-sm-2 col-form-label">Color</label>
                <div class="col-sm-10">
                  <input
                    :id="`color-${idx}`"
                    class="form-control form-control-color"
                    type="color"
                    v-model.lazy="track.color"
                  />
                </div>
              </div>
              <div class="row mb-3">
                <div class="col-sm-2">Delete?</div>
                <div class="col-sm-10">
                  <button class="btn btn-danger" type="button" @click="annotations.tracks.splice(idx, 1)">
                    <b class="bi bi-trash"></b>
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
                    <input type="text" class="form-control" v-model.lazy="range.label" />
                  </td>
                  <td>
                    <input type="number" class="form-control" v-model.lazy="range.start" min="1" :max="range.end - 1" />
                  </td>
                  <td>
                    <input
                      type="number"
                      class="form-control"
                      v-model.lazy="range.end"
                      :min="range.start + 1"
                      :max="frames.at(-1)"
                    />
                  </td>
                  <td>
                    <button class="btn btn-danger" type="button" @click="track.ranges.splice(i, 1)">
                      <b class="bi bi-trash"></b>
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

<style lang="scss" scoped></style>
