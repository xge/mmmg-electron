<script lang="ts">
  import {defineComponent} from "vue";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import JsPanel from "./JsPanel.vue";
  import type {Module, ModuleParamDiff} from "@types";

  export default defineComponent({
    name: "ParamDiffPanel",
    components: {JsPanel},
    props: {moduleName: {type: String, required: true}},
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      mod: {} as Module,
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
      this.mod = m!;
      this.parameters = m!.diff!;
    },
    methods: {
      paramToString(param: number | string): string {
        let result = param;
        try {
          result = JSON.parse(param as string);
        } catch (error) {
          console.error(`Unable to parse ${param}: ${error}`);
        }
        return JSON.stringify(result, undefined, 4);
      }
    }
  });
</script>

<template>
  <JsPanel :visible="true" :options="panelOptions" @close="moduleGraphStore.deselectParamDiff(mod)">
    <div v-for="parameter in parameters" :key="parameter.name" class="mb-4">
      <p class="param-label">Parameter: {{ parameter.name }}</p>
      <Diff
        :prev="paramToString(parameter.oldValue)"
        :current="paramToString(parameter.newValue)"
        language="json"
        :folding="true"
        :virtual-scroll="false"
      />
    </div>
  </JsPanel>
</template>

<style lang="scss">
  .param-label {
    font-size: 0.8rem;
    padding-left: 80px; // magic number: left-align with diff without line number
  }
</style>
