<script lang="ts">
  import {defineComponent} from "vue";
  import {useModuleGraphStore} from "../../stores/modulegraph";
  import JsPanel from "./JsPanel.vue";
  import {ModuleParamDiff} from "src/types";

  export default defineComponent({
    name: "ParamDiffPanel",
    components: {JsPanel},
    props: {moduleName: {type: String, required: true}},
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      parameters: [] as ModuleParamDiff[]
    }),
    computed: {
      options() {
        return this.moduleGraphStore.panelDefaultOptions;
      },
      panelOptions() {
        return {
          config: this.options,
          headerTitle: `Parameter Diff for Module ${this.moduleName}`,
          headerControls: {
            maximize: "remove",
            close: {size: "sm"}
          }
        };
      }
    },
    mounted() {
      const m = this.moduleGraphStore.diff.supergraph.modules.find(m => m.name === this.moduleName);
      this.parameters = m!.diff!;
    }
  });
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions">
    <div v-for="parameter in parameters" :key="parameter.name" class="mb-4">
      <p class="param-label">Parameter: {{ parameter.name }}</p>
      <Diff :prev="JSON.stringify(parameter.oldValue)" :current="JSON.stringify(parameter.newValue)" language="json" />
    </div>
  </JsPanel>
</template>

<style lang="scss">
  .param-label {
    font-size: 0.8rem;
    padding-left: 80px; // magic number: left-align with diff without line number
  }
</style>
