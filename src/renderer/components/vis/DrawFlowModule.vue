<script lang="ts">
import type {PropType} from "vue";
import {defineComponent} from "vue";
import type {Diff, Module} from "~shared/types";
import {useModuleGraphStore} from "../../stores/modulegraph";

export default defineComponent({
  name: "DrawFlowModule",
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    return {moduleGraphStore};
  },
  props: {
    mod: {
      type: Object as PropType<Module>,
      required: true
    }
  },
  data: () => ({
    diffValues: {}
  }),
  computed: {
    diff() {
      return this.moduleGraphStore.diff.diff as Diff;
    },
    moduleClass() {
      if (this.mod.temp === 30) {
        return "hot";
      } else if (this.mod.temp === 0) {
        return "cold";
      } else {
        return "neutral";
      }
    }
  },
  mounted() {
    const parent = this.$el.parentNode;
    parent.classList.add(this.moduleClass);
  },
  watch: {
    diff() {
      if (Object.keys(this.diff.modules).includes("iterable_item_removed")) {
        for (const mod of Object.values(this.diff.modules.iterable_item_removed!)) {
          if (mod.name === this.mod.name) {
            console.log(`We were removed: ${this.mod.name}`);
          }
        }
      }
    }
  }
});
</script>

<template>
  <div class="DrawflowModule" :class="moduleClass">
    <div class="header">{{ mod.type }}</div>
    <div class="body">
      {{ mod.name }}
    </div>
  </div>
</template>

<style lang="scss">
.DrawflowModule {
  color: white;
  text-align: center;

  .header {
    padding: 4px;
    font-weight: bold;
    background-color: #28548c;
  }

  .body {
    padding: 4px;
    background-color: #162842;
  }

  &.change {
    .header {
      background-color: var(--bs-yellow);
    }
  }

  &.add {
    .header {
      background-color: var(--bs-green);
    }
  }

  &.remove {
    .header {
      background-color: var(--bs-red);
    }
  }
}
</style>
