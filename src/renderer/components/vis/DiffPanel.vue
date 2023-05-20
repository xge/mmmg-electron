<script lang="ts">
import {defineComponent} from "vue";
import JsPanel from "./JsPanel.vue";
import {useModuleGraphStore} from "../../stores/modulegraph";

export default defineComponent({
  name: "DiffPanel",
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    return {moduleGraphStore};
  },
  data: () => ({}),
  components: {JsPanel},
  computed: {
    diff() {
      return this.moduleGraphStore.diff;
    },
    options() {
      return this.moduleGraphStore.panelDefaultOptions;
    },
    panelOptions() {
      return {
        config: this.options,
        headerTitle: "Diff Panel",
        contentSize: "1400 600"
      };
    }
  }
});
</script>

<template>
  <js-panel :visible="true" :options="panelOptions">
    <Diff
      language="json"
      :current="JSON.stringify(diff.first, undefined, 2)"
      :prev="JSON.stringify(diff.second, undefined, 2)"
      mode="split"
      :folding="false"
    />
  </js-panel>
</template>
