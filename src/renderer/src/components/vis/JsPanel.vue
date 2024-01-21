<script setup lang="ts">
  import type {IJSPanelInstance, IJSPanelOptions} from "jspanel4";
  import {jsPanel} from "jspanel4/es6module/jspanel";
  import {computed, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch} from "vue";

  const slots = useSlots();

  const props = defineProps<{
    visible: boolean;
    options: IJSPanelOptions;
  }>();

  const panel = ref<IJSPanelInstance>();
  const el = ref<HTMLDivElement>();
  const panelOptions = computed(() => {
    return Object.assign({onclosed: close}, props.options);
  });

  const emit = defineEmits(["close", "update:visible"]);

  watch(
    () => props.visible,
    (isVisible: boolean) => {
      if (isVisible) {
        createPanel();
      }
    }
  );

  onMounted(() => {
    if (props.visible) {
      createPanel();
    }
  });

  onBeforeUnmount(() => {
    panel.value?.close();
  });

  async function createPanel(): Promise<void> {
    await nextTick();

    let options = Object.assign({content: el.value}, panelOptions.value);

    if (slots.headerToolbar) {
      options = Object.assign({headerToolbar: slots.headerToolbar()[0].el}, options);
    }
    panel.value = jsPanel.create(options);
  }

  function close(): void {
    emit("close");
    emit("update:visible", false);
  }
</script>

<template>
  <div v-if="visible" ref="el">
    <slot />
    <slot name="headerToolbar" />
  </div>
</template>

<style lang="scss">
  @import "jspanel4/es6module/jspanel.css";
  .jsPanel-content {
    font-family: system-ui, sans-serif;
  }
</style>
