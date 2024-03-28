<script setup lang="ts">
  import {q, useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {CallApiType, History, ModuleGraphCall} from "@types";
  import type {EChartsOption} from "echarts";
  import type {IJSPanelOptions} from "jspanel4";
  import {computed, onMounted, provide, ref, watch} from "vue";
  import VChart, {THEME_KEY} from "vue-echarts";
  import JsPanel from "./JsPanel.vue";
  import ChartBuilder from "./CallPanel/ChartBuilder";
  import pad from "@renderer/utils/pad";

  provide(THEME_KEY.toString(), "megamol");

  const moduleGraphStore = useModuleGraphStore();
  const props = defineProps<{
    parent: string;
  }>();

  const el = ref<HTMLElement>();
  const callPanelVC = ref<typeof VChart>();
  const currentColor = ref("#28548c");
  const secondColor = ref("#6c757d");
  const option = ref<EChartsOption>();
  const visible = ref(true);
  const panelOptions = computed<IJSPanelOptions>(() => ({
    config: options.value,
    headerTitle: (moduleGraphStore.moduleGraph.calls.filter(c => c.parent === props.parent)[0] as ModuleGraphCall)
      .parent,
    contentSize: {
      width: "1280px",
      height: "380px"
    }
  }));

  const frameNumbersCurrent = computed(() => pad(currentFrame.value, 90));

  const global_cpu = computed(() =>
    moduleGraphStore.globalData.frametime.filter(g => frameNumbersCurrent.value.includes(g.frame))
  );
  const global_gpu = computed(() =>
    moduleGraphStore.globalData.frametime_gl.filter(g => frameNumbersCurrent.value.includes(g.frame))
  );

  const api = ref<CallApiType>("CPU");
  watch(api, updateChart);

  const apis = ref<CallApiType[]>(["CPU", "OpenGL"]);
  const currentHistory = ref<History>({} as History);
  const secondHistory = ref<History>({} as History);

  const callbacks = computed<string[]>(() => Array.from(new Set(currentFrames.value?.map(f => f.name))));
  const call = computed(
    () => moduleGraphStore.moduleGraph.calls.filter(c => c.parent === props.parent)[0] as ModuleGraphCall
  );

  const currentFrame = computed(() => moduleGraphStore.currentFrame);
  const currentFrames = computed(() => currentHistory.value.frames?.filter(f => f.api === api.value));
  watch(currentFrame, loadDataAndUpdateChart);

  const metric = computed(() => moduleGraphStore.metric);
  watch(metric, updateChart);

  const showTooltip = ref(true);
  watch(showTooltip, () => {
    const vc = callPanelVC.value!;
    vc.setOption({
      axisPointer: {
        triggerTooltip: showTooltip.value
      }
    });
  });

  const secondFrame = computed(() => moduleGraphStore.secondFrame);

  const options = computed(() => moduleGraphStore.panelDefaultOptions);

  onMounted(loadDataAndUpdateChart);

  async function loadData(): Promise<(void | History)[]> {
    return Promise.all([
      q.add(() => window.api.getHistory(props.parent, currentFrame.value), {priority: 1}),
      q.add(() => window.api.getHistory(props.parent, secondFrame.value), {priority: 1})
    ]);
  }

  function loadDataAndUpdateChart(): void {
    loadData().then(data => {
      currentHistory.value = data[0]!;
      secondHistory.value = data[1]!;
      el.value!.style.height = `${Math.max(500, currentHistory.value.callbacks.length * 250)}px`;
      updateChart();
    });
  }

  function updateChart(): void {
    const builder = new ChartBuilder(props.parent);
    builder.callbacks = callbacks.value;
    builder.metric = metric.value;
    builder.api = api.value;
    builder.currentFrame = currentFrame.value;
    builder.secondFrame = secondFrame.value;
    console.log("builder.build()");
    const ref_data =
      api.value === "CPU" ? global_cpu.value.map(cpu => cpu.total_time) : global_gpu.value.map(gl => gl.total_time);
    option.value = builder.build(
      ref_data,
      currentHistory.value.frames.filter(f => f.api === api.value),
      secondHistory.value.frames?.filter(f => f.api === api.value)
    );
  }
</script>
<template>
  <JsPanel :visible="visible" :options="panelOptions" @close="moduleGraphStore.deselectCall(call)">
    <div class="CallDetail">
      <header>
        <div>
          <small v-if="currentHistory.callbacks">
            <span class="ref-marker" :style="{backgroundColor: currentColor}" />
            Reference at Frame {{ currentFrame }}
            <span v-if="secondFrame > -1">
              and
              <span class="ref-marker" :style="{backgroundColor: secondColor}" />
              Variant at Frame {{ secondFrame }}
            </span>
          </small>
        </div>
        <div>
          <div class="form-check">
            <input id="flexCheckDefault" v-model="showTooltip" class="form-check-input" type="checkbox" />
            <label class="form-check-label" for="flexCheckDefault">Show Tooltip</label>
          </div>
        </div>
        <div>
          <label for="selectApi">API:</label>
          <select id="selectApi" v-model="api">
            <option v-for="a in apis" :key="a" :value="a">
              {{ a }}
            </option>
          </select>
        </div>
      </header>
      <main ref="el">
        <v-chart ref="callPanelVC" :option="option" autoresize />
      </main>
    </div>
  </JsPanel>
</template>

<style lang="scss" scoped>
  .CallDetail {
    color: white;
  }

  .CallDetail > header {
    display: flex;
    justify-content: space-between;
  }

  .CallDetail > main {
    min-height: 380px;
  }

  span.ref-marker {
    display: inline-block;
    margin-left: 4px;
    border-radius: 10px;
    width: 10px;
    height: 10px;
  }
</style>
