<script lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {defineComponent} from "vue";

  export default defineComponent({
    name: "ToolBar",
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    computed: {
      datadir() {
        return this.moduleGraphStore.datadir;
      },
      currentFrame() {
        return this.moduleGraphStore.currentFrame;
      },
      secondFrame() {
        return this.moduleGraphStore.secondFrame;
      },
      picking: {
        get() {
          return this.moduleGraphStore.picking;
        },
        set(value) {
          this.moduleGraphStore.picking = value;
        }
      }
    }
  });
</script>

<template>
  <div id="toolbar-container" class="container-fluid">
    <div class="row">
      <div class="col-2">
        <div class="input-group-sm">
          <input id="datadir" v-model="datadir" class="form-control-sm" name="datadir" type="text" disabled />
          <button class="btn btn-sm" type="button" data-bs-toggle="modal" data-bs-target="#staticBackdrop">
            <i class="bi bi-folder-fill" />
          </button>
        </div>
      </div>
      <div class="col-4">
        <div class="btn-group btn-group-sm">
          <button class="btn btn-primary btn-sm" type="button">Frame {{ currentFrame }}</button>
          <button class="btn btn-primary btn-sm" type="button" @click="scrollTo(currentFrame)">
            <i class="bi bi-search" />
          </button>
          <button
            class="btn btn-primary btn-sm"
            type="button"
            :class="{active: picking === 'FIRST'}"
            @click="picking = 'FIRST'"
          >
            <i class="bi bi-bullseye" />
          </button>
          <button :disabled="secondFrame === -1" class="btn btn-secondary btn-sm" type="button">
            Frame {{ secondFrame }}
          </button>
          <button
            :disabled="secondFrame === -1"
            class="btn btn-secondary btn-sm"
            type="button"
            @click="scrollTo(secondFrame)"
          >
            <i class="bi bi-search" />
          </button>
          <button
            :disabled="currentFrame === -1"
            class="btn btn-secondary btn-sm"
            type="button"
            :class="{active: picking === 'SECOND'}"
            @click="picking = 'SECOND'"
          >
            <i class="bi bi-bullseye" />
          </button>
        </div>
      </div>
    </div>
  </div>
  <div id="staticBackdrop" class="modal fade" data-bs-backdrop="static" data-bs-keyboard="false" tabindex="-1">
    <div class="modal-dialog">
      <div class="modal-content">
        <div class="modal-header">
          <h1 id="staticBackdropLabel" class="modal-title fs-5">Leave {{ datadir }}?</h1>
          <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close" />
        </div>
        <div class="modal-body">
          Changing the data directory clears your current session.
          <br />
          Are you sure?
        </div>
        <div class="modal-footer">
          <router-link v-slot="{navigate}" to="/" custom>
            <button type="button" class="btn btn-success" role="link" data-bs-dismiss="modal" @click="navigate">
              Yes
            </button>
          </router-link>
          <button type="button" class="btn btn-danger" data-bs-dismiss="modal">No</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
  #toolbar-container {
    border-bottom: 2px solid var(--bs-secondary);
  }
</style>
