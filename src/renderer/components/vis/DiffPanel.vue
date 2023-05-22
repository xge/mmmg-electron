<script lang="ts">
import VueJsonPretty from "vue-json-pretty";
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
  components: {JsPanel, VueJsonPretty},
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
    <vue-json-pretty
      :data="diff.diff"
      :deep="2"
      :show-length="true"
      :show-icon="true"
      :show-double-quotes="false"
      :collapsed-on-click-brackets="true"
    />
  </js-panel>
</template>

<style lang="scss">
@import "vue-json-pretty/lib/styles.css";
</style>
