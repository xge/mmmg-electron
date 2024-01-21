<script lang="ts">
  /**
   * THIS MODULE MUST BE IN OPTION API
   * DrawFlow does not support Composition API SFCs.
   * Yes, there is an official example, claiming that DrawFlow does, but it does not.
   * Just stick with Option API.
   */
  import type {PropType} from "vue";
  import {defineComponent} from "vue";
  import type {Module, ModuleParamDiff} from "@types";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";

  export default defineComponent({
    name: "DrawFlowModule",
    props: {
      mod: {
        type: Object as PropType<Module>,
        required: true
      }
    },
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      added: false,
      diffValues: {},
      deleted: false,
      updated: false,
      myDiff: [] as ModuleParamDiff[]
    }),
    computed: {
      diff() {
        return this.moduleGraphStore.diff;
      },
      changeType(): "FIRST" | "SECOND" | "BOTH" | "UNCHANGED" | undefined {
        if (this.diff.supergraph) {
          const changes = this.diff.supergraph.modules.find(module => module.name === this.mod.name);

          if (changes && changes.diff && changes.diff.length === 0) {
            return "UNCHANGED";
          }

          return changes?.isin;
        } else {
          return undefined;
        }
      }
    },
    mounted() {
      const cssclass = this.changeType;
      if (cssclass) this.setClass(cssclass);
    },
    methods: {
      setClass(cssclass: string) {
        const parent = this.$el.parentNode as HTMLDivElement;
        parent.classList.add(cssclass);
      },
      showDiff() {
        this.moduleGraphStore.toggleParamDiff(this.mod);
      }
    }
  });
</script>

<template>
  <div class="DrawflowModule">
    <header>
      {{ mod.type }}
      <i v-if="changeType === 'BOTH'" class="bi bi-file-earmark-diff" @click="showDiff()" />
    </header>
    <div class="body">
      {{ mod.name }}
    </div>
  </div>
</template>

<style lang="scss">
  .DrawflowModule {
    border: 1px solid var(--bs-secondary);
    color: white;
    text-align: center;

    header {
      padding: 4px;
      font-weight: bold;
      background-color: #28548c;
    }

    .body {
      padding: 4px;
      background-color: #162842;
    }
  }
</style>
