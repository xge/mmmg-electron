<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";

  const moduleGraphStore = useModuleGraphStore();
</script>

<template>
  <div class="input-group mb-4">
    <button class="btn btn-secondary" type="button" @click="moduleGraphStore.loadSession()">
      <i class="bi bi-folder2-open" />
      Load
    </button>
    <button class="btn btn-secondary ms-2" type="button" @click="moduleGraphStore.saveSession()">
      <i class="bi bi-floppy" />
      Save
    </button>
  </div>
</template>
