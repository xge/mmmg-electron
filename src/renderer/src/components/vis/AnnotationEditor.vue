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
      annotations() {
        return this.moduleGraphStore.annotations;
      },
      options() {
        return this.moduleGraphStore.panelDefaultOptions;
      },
      panelOptions() {
        return {
          config: this.options,
          headerTitle: "Annotation Editor",
          setStatus: "minimized"
        };
      }
    }
  });
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions">
    <div id="annot-accordion" class="accordion accordion-flush">
      <div class="accordion-item" v-for="(track, idx) in annotations.tracks" :key="track.name">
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
                  <input :id="`name-${idx}`" type="text" class="form-control" v-model="track.name" />
                </div>
              </div>
              <div class="row mb-3">
                <label :for="`color-${idx}`" class="col-sm-2 col-form-label">Color</label>
                <div class="col-sm-10">
                  <input
                    :id="`color-${idx}`"
                    class="form-control form-control-color"
                    type="color"
                    v-model="track.color"
                  />
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  </JsPanel>
</template>

<style lang="scss" scoped></style>
