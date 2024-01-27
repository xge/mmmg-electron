<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {computed, ref} from "vue";

  const moduleGraphStore = useModuleGraphStore();
  const targetTime = computed({
    get() {
      return moduleGraphStore.targetTime;
    },
    set(value) {
      moduleGraphStore.targetTime = value;
    }
  });
  const targetTimes = ref<(string | number)[]>([
    "None",
    8.33 * 1000000,
    16.67 * 1000000,
    33.33 * 1000000,
    100 * 1000000
  ]);
</script>

<template>
  <form>
    <div class="form-floating mb-2">
      <select id="targetTimeSelectGlobal" v-model="targetTime" class="form-select">
        <option value="None">None</option>
        <option v-for="t in targetTimes.slice(1)" :key="t" :value="t">
          {{ ((t as number) / 1000000).toFixed(2) }} ms
        </option>
      </select>
      <label for="targetTimeSelectGlobal" class="mr-3">Frame budget:</label>
    </div>
  </form>
</template>
