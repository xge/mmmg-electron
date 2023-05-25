<script lang="ts">
import type {PropType} from "vue";
import {defineComponent} from "vue";
import type {Module, ModuleDiff} from "~shared/types";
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
    added: false,
    diffValues: {},
    deleted: false,
    updated: false,
    myDiff: {} as ModuleDiff
  }),
  computed: {
    diff() {
      return this.moduleGraphStore.diff;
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
    const parent = this.$el.parentNode as HTMLDivElement;
    parent.classList.add(this.moduleClass);
  },
  watch: {
    diff() {
      if (Object.keys(this.diff).length === 0) {
        this.added = false;
        this.updated = false;
        this.deleted = false;
        this.myDiff = {} as ModuleDiff;
        const parent = this.$el.parentNode;
        parent.classList.add(this.moduleClass);
      } else {
        const myDiff = this.diff.diff.modules.filter(m => m.name === this.mod.name)[0];
        this.added = false;
        this.deleted = myDiff.deleted;
        this.updated = !myDiff.deleted && myDiff.parameterChanges.length > 0;
        this.myDiff = myDiff;
        const parent = this.$el.parentNode as HTMLDivElement;
        parent.classList.remove(this.moduleClass);
      }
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
    <footer class="added" v-if="added">Added</footer>
    <footer class="updated" v-if="updated">
      <details>
        <summary>Parameters changed</summary>
        <div class="content">
          <p v-for="c in myDiff.parameterChanges" :key="c.name">
            {{ c.name }}
            <br />
            <code>{{ `${c.oldValue}`.substring(0, 11) }} [...]</code>
            <br />
            <code>{{ `${c.newValue}`.substring(0, 11) }} [...]</code>
          </p>
        </div>
      </details>
    </footer>
    <footer class="deleted" v-if="deleted">Deleted</footer>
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
