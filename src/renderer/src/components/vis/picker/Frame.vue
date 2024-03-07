<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {computed} from "vue";

  defineEmits<{
    (e: "scrollTo", frame: number): void;
  }>();

  const moduleGraphStore = useModuleGraphStore();
  const picking = computed({
    get() {
      return moduleGraphStore.picking;
    },
    set(value) {
      moduleGraphStore.picking = value;
    }
  });
  const currentFrame = computed(() => moduleGraphStore.currentFrame);
  const secondFrame = computed(() => moduleGraphStore.secondFrame);
</script>

<template>
  <div class="btn-group mb-2">
    <button class="btn btn-primary" type="button">Frame {{ currentFrame }}</button>
    <button class="btn btn-primary" type="button" @click="$emit('scrollTo', currentFrame)">
      <i class="bi bi-search" />
    </button>
    <button class="btn btn-primary" type="button" :class="{active: picking === 'FIRST'}" @click="picking = 'FIRST'">
      <i class="bi bi-bullseye" />
    </button>
    <button :disabled="secondFrame === -1" class="btn btn-secondary" type="button">Frame {{ secondFrame }}</button>
    <button
      :disabled="secondFrame === -1"
      class="btn btn-secondary"
      type="button"
      @click="$emit('scrollTo', secondFrame)"
    >
      <i class="bi bi-search" />
    </button>
    <button
      :disabled="currentFrame === -1"
      class="btn btn-secondary"
      type="button"
      :class="{active: picking === 'SECOND'}"
      @click="picking = 'SECOND'"
    >
      <i class="bi bi-bullseye" />
    </button>
    <button
      :disabled="secondFrame === -1"
      class="btn btn-secondary"
      type="button"
      @click="moduleGraphStore.deselectSecond()"
    >
      <i class="bi bi-trash" />
    </button>
  </div>
</template>
