<script setup lang="ts">
  import {jsPanel} from "jspanel4/es6module/jspanel.js";
  import {computed, nextTick, onBeforeUnmount, onMounted, ref, useSlots, watch} from "vue";

  const slots = useSlots();

  const props = defineProps({
    visible: {
      type: Boolean,
      default: false
    },
    options: {
      type: Object,
      default: () => ({})
    }
  });

  let panel = ref({});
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
    /* @ts-ignore no types for JsPanel available */
    panel?.close();
  });

  async function createPanel(): Promise<void> {
    await nextTick();

    let options = Object.assign({content: el.value}, panelOptions.value);

    if (slots.headerToolbar) {
      options = Object.assign({headerToolbar: slots.headerToolbar()[0].el}, options);
    }
    panel = jsPanel.create(options);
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
