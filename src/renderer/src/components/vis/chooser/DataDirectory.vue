<script setup lang="ts">
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import {computed} from "vue";

  const moduleGraphStore = useModuleGraphStore();
  const datadir = computed(() => moduleGraphStore.datadir);
</script>

<template>
  <div class="input-group mb-4">
    <input id="datadir" v-model="datadir" class="form-control" name="datadir" type="text" disabled />
    <button class="btn btn-outline-secondary" type="button" data-bs-toggle="modal" data-bs-target="#staticBackdrop">
      <i class="bi bi-folder-fill" />
    </button>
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
