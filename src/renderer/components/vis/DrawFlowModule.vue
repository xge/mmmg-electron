<script lang="ts">
  import type {PropType} from "vue";
  import {defineComponent} from "vue";
  import type {Module, ModuleParamDiff} from "../../../types";
  import {useModuleGraphStore} from "../../stores/modulegraph";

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
      }
    }
  });
</script>

<template>
  <div class="DrawflowModule">
    <header>
      {{ mod.type }}
    </header>
    <div class="body">
      {{ mod.name }}
    </div>
    <footer v-if="added" class="added">Added</footer>
    <footer v-if="updated" class="updated">
      <details>
        <summary>Parameters changed</summary>
        <div class="content">
          <p v-for="c in myDiff" :key="c.name">
            {{ c.name }}
            <br />
            <code>{{ `${c.oldValue}`.substring(0, 11) }} [...]</code>
            <br />
            <code>{{ `${c.newValue}`.substring(0, 11) }} [...]</code>
          </p>
        </div>
      </details>
    </footer>
    <footer v-if="deleted" class="deleted">Deleted</footer>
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

    footer {
      width: 100%;
    }

    footer.updated {
      background-color: var(--bs-yellow);
      .content {
        padding-left: 4px;
        text-align: left;
      }
    }

    footer.added {
      background-color: var(--bs-green);
    }

    footer.deleted {
      background-color: var(--bs-red);
    }
  }
</style>
