<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {Module, ModuleParamDiff} from "@types";
  import type {IJSPanelOptions} from "jspanel4";
  import {computed, onMounted, ref} from "vue";
  import JsPanel from "./JsPanel.vue";

  const props = defineProps<{
    moduleName: string;
  }>();

  const moduleGraphStore = useModuleGraphStore();

  const mod = ref<Module>({} as Module);
  const parameters = ref<ModuleParamDiff[]>([] as ModuleParamDiff[]);
  const panelOptions = computed<IJSPanelOptions>(() => {
    return {
      config: moduleGraphStore.panelDefaultOptions,
      headerTitle: `Parameter Diff for Module ${props.moduleName}`,
      headerControls: {
        maximize: "remove",
        close: "show",
        size: "sm"
      }
    };
  });

  onMounted(() => {
    const m = moduleGraphStore.diff.supergraph.modules.find(m => m.name === props.moduleName);
    mod.value = m!;
    parameters.value = m!.diff!;
  });

  function paramToString(param: number | string): string {
    let result = param;
    try {
      result = JSON.parse(param as string);
    } catch (error) {
      console.error(`Unable to parse ${param}: ${error}`);
    }
    return JSON.stringify(result, undefined, 4);
  }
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
