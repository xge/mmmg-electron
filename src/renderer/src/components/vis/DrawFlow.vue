<script setup lang="ts">
  import Legend from "./assets/Legend.js";

  import * as dagre from "@pintora/dagre";
  import * as graphlib from "@pintora/graphlib";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";
  import type {ModuleGraph, ModuleGraphCall} from "@types";
  import * as d3 from "d3";
  import type {ConnectionEvent, DrawflowExport} from "drawflow";
  import Drawflow from "drawflow";
  import {computed, getCurrentInstance, h, markRaw, onMounted, ref, render, watch} from "vue";
  import DrawFlowModule from "./DrawFlowModule.vue";

  const moduleGraphStore = useModuleGraphStore();

  const currentFrame = computed(() => moduleGraphStore.currentFrame);
  const secondFrame = computed(() => moduleGraphStore.secondFrame);
  const drawflowEl = ref<HTMLDivElement>();
  const editor = ref<Drawflow>();
  const nodeIds = ref<{[key: string]: number}>();
  const callIds = ref<
    {
      parent: string;
      outputNodeId: string;
      inputNodeId: string;
      outputName: string;
      inputName: string;
    }[]
  >([]);
  const domain = ref([-1, 0, 1]);

  const mg = ref<ModuleGraph>();
  const mode = ref<"SINGLE" | "DIFF">("SINGLE");
  const metrics = computed(() => moduleGraphStore.metrics);

  const reference = ref<string>();
  const references = ref<string[]>();
  const referencePinned = ref(false);

  const customTick = ref(-1);
  watch(customTick, updateColorLegend);

  function findMostExpensiveCall(): string {
    return mg
      .value!.calls.filter(call => Object.keys(call.time).includes(`${moduleGraphStore.currentFrame}`))
      .sort(
        (a, b) =>
          b.time[moduleGraphStore.currentFrame][metric.value] - a.time[moduleGraphStore.currentFrame][metric.value]
      )[0].parent;
  }

  const metric = computed({
    get() {
      return moduleGraphStore.metric;
    },
    set(value) {
      moduleGraphStore.metric = value;
    }
  });
  watch(metric, () => decideWhatToDo("METRIC"));

  const diff = computed(() => moduleGraphStore.diff);
  watch(diff, () => decideWhatToDo("DIFF"), {deep: true});

  const moduleGraph = computed(() => moduleGraphStore.moduleGraph);
  watch(moduleGraph, () => decideWhatToDo("SINGLE"), {deep: true});

  function decideWhatToDo(whatChanged: "SINGLE" | "DIFF" | "REF" | "METRIC"): void {
    switch (whatChanged) {
      case "SINGLE": {
        // yep this can be a diff nonetheless
        // if triggered when there is a second frame already selected but the first one was changed...
        if (secondFrame.value > -1) {
          decideWhatToDo("DIFF");
          break;
        }
        mode.value = "SINGLE";
        mg.value = moduleGraph.value;

        const references_value = mg.value.calls
          .filter(call => Object.keys(call.time).includes(`${moduleGraphStore.currentFrame}`))
          .map(call => call.parent);
        references.value = references_value;

        // set reference to mexp if not pinned
        // set reference to mexp if old reference was like "Frame xxx" (= coming from a diff view)
        if (referencePinned.value === false || reference.value?.startsWith("Frame")) {
          reference.value = findMostExpensiveCall();
        }

        referencePinned.value = false;

        drawGraph();
        colorCalls();
        break;
      }
      case "DIFF":
        if (secondFrame.value === -1) {
          // Diff was re-initialized and set to {}.
          break;
        }
        mode.value = "DIFF";
        mg.value = diff.value.supergraph;
        references.value = [`Frame: ${moduleGraphStore.currentFrame}`];
        reference.value = references.value[0];
        referencePinned.value = true;
        drawGraph();
        colorCalls();
        break;
      case "REF":
        colorCalls();
        break;
      case "METRIC":
        referencePinned.value = true;
        if (mode.value === "SINGLE") {
          moduleGraphStore.loadFrame(currentFrame.value);
        } else {
          moduleGraphStore.loadDiff(currentFrame.value, secondFrame.value);
        }
        break;
    }
  }

  onMounted(() => {
    const vueWrapper = {version: 3, h, render};
    const internalInstance = getCurrentInstance()!;
    internalInstance.appContext.app._context.config.globalProperties.$df = editor.value;

    editor.value = new Drawflow(drawflowEl.value!, vueWrapper, internalInstance.appContext.app._context);
    editor.value.start();
    // editor.value.editor_mode = "view";
    editor.value.reroute = true;
    editor.value.reroute_fix_curvature = true;
    editor.value.on("connectionSelected", link => selectCall(link));
  });

  function colorCalls(): void {
    console.debug(
      `Coloring calls for F${currentFrame.value} ${metric.value}. Reference is set to: ${reference.value}.`
    );
    /**
     * different coloring for single and diff view
     *  - single view: one call as global reference
     *  - diff view: per-call diff is already included in data. domain is [min, 0.0, max]!
     */

    if (mode.value === "SINGLE") {
      const domain_values = mg
        .value!.calls.filter(call => Object.keys(call.time).length > 0)
        .map(call => call.time[moduleGraphStore.currentFrame][metric.value]);

      const referenceValue = mg.value!.calls.find(call => call.parent === reference.value)!;
      if (referenceValue === undefined) {
        reference.value = findMostExpensiveCall();
      }

      domain.value = [
        Math.min(...domain_values),
        referenceValue.time[moduleGraphStore.currentFrame][metric.value],
        Math.max(...domain_values)
      ];
      const color = getCallScale();
      mg.value!.calls.forEach(c => {
        const svg = getSvgForCall(c)!;
        if (Object.keys(c.time).includes(`${moduleGraphStore.currentFrame}`)) {
          const temp = c.time[moduleGraphStore.currentFrame][metric.value];
          svg.querySelector("path")!.style.stroke = color(temp);

          // Mark reference call by triple its stroke width
          if (reference.value === c.parent) {
            svg.querySelector("path")!.style.strokeWidth = "15px";
          } else {
            svg.querySelector("path")!.style.strokeWidth = "5px";
          }

          const p = svg.firstChild! as SVGPathElement;
          p.addEventListener("mouseenter", () => (customTick.value = temp));
          p.addEventListener("mouseleave", () => (customTick.value = -1));
        } else {
          svg.querySelector("path")!.style.stroke = "var(--bs-secondary)";
          svg.querySelector("path")!.style.strokeDasharray = "24";
        }
      });
    } else if (mode.value === "DIFF") {
      const domain_values = mg
        .value!.calls.filter(call => Object.keys(call).includes("diff"))
        .map(call => call.diff![metric.value]);
      domain.value = [Math.min(...domain_values), 0.0, Math.max(...domain_values)];
      const color = getCallScale();
      mg.value!.calls.forEach(c => {
        const svg = getSvgForCall(c)!;
        switch (c.isin!) {
          case "FIRST": {
            svg.querySelector("path")!.style.strokeDasharray = "24";
            svg.querySelector("path")!.style.stroke = "var(--bs-danger-bg-subtle)";
            break;
          }
          case "SECOND": {
            svg.querySelector("path")!.style.strokeDasharray = "24";
            svg.querySelector("path")!.style.stroke = "var(--bs-success-bg-subtle)";
            break;
          }
          case "BOTH": {
            if (Object.hasOwn(c, "diff")) {
              const temp = c.diff![metric.value];
              svg.querySelector("path")!.style.stroke = color(temp);
              const p = svg.firstChild! as SVGPathElement;
              p.addEventListener("mouseenter", () => (customTick.value = temp));
              p.addEventListener("mouseleave", () => (customTick.value = -1));
            } else {
              svg.querySelector("path")!.style.stroke = "var(--bs-secondary)";
              svg.querySelector("path")!.style.strokeDasharray = "24";
            }
            break;
          }
        }
      });
    }

    // Don't forget to update the legend as well!
    updateColorLegend();
  }
  function drawGraph(): void {
    console.debug(`Drawing the graph in ${mode.value} mode.`);
    editor.value!.clear();
    // moduleGraphStore.selectedCalls.clear(); // FIXME
    // references.value = [];
    nodeIds.value = {};

    for (const mod of mg.value!.modules) {
      const OUT = mod.slots.filter(s => s.type === "OUT");
      const IN = mod.slots.filter(s => s.type === "IN");

      editor.value!.registerNode(mod.name, markRaw(DrawFlowModule), {mod: mod}, {});
      const n = editor.value!.addNode(
        mod.name,
        IN.length,
        OUT.length,
        mod.x,
        mod.y,
        mod.type,
        {},
        mod.name,
        "vue"
      ) as number;
      nodeIds.value[mod.name] = n;
    }

    for (const c of mg.value!.calls) {
      const id_output = nodeIds.value[c.sourceModule];
      const output_slot_id = getSlotId(c.sourceModule, c.sourceSlot, "OUT");

      const id_input = nodeIds.value[c.targetModule];
      const input_slot_id = getSlotId(c.targetModule, c.targetSlot, "IN");

      // addConnection(id_output, id_input, output_class, input_class)
      editor.value!.addConnection(
        `${id_output}`,
        `${id_input}`,
        `output_${output_slot_id + 1}`,
        `input_${input_slot_id + 1}`
      );
      callIds.value.push({
        parent: c.parent,
        outputNodeId: `${id_output}`,
        inputNodeId: `${id_input}`,
        outputName: `output_${output_slot_id + 1}`,
        inputName: `input_${input_slot_id + 1}`
      });
    }

    const layout = layoutGraph(editor.value!.export());
    editor.value!.clear();
    editor.value!.import(layout);
  }
  function getCallFromLink(l: ConnectionEvent): ModuleGraphCall {
    const c = callIds.value.find(
      x =>
        x.outputNodeId === l.output_id &&
        x.inputNodeId == l.input_id &&
        x.outputName === l.output_class &&
        x.inputName === l.input_class
    );
    return mg.value!.calls.find(call => call.parent === c!.parent)!;
  }
  function getCallScale(): d3.ScaleLinear<string, string, never> | d3.ScaleDiverging<string> {
    if (domain.value[0] === domain.value[1]) {
      // ref is lowest value -> everything else is more expensive -> use red scale
      return d3
        .scaleLinear<string>()
        .domain([domain.value[2], domain.value[1]])
        .range(["rgb(103, 0, 31)", "rgb(242, 239, 238)"]);
    }
    if (domain.value[1] === domain.value[2]) {
      // ref is highest value -> everything else is cheaper -> use blue scale
      return d3
        .scaleLinear<string>()
        .domain([domain.value[1], domain.value[0]])
        .range(["rgb(242, 239, 238)", "rgb(5, 48, 97)"]);
    } else {
      // we need a diverging scale
      const maxDiff = Math.max(...domain.value.map(val => Math.abs(val - domain.value[1]))); // find biggest difference
      return d3
        .scaleDiverging<string>(d3.interpolateRdBu)
        .domain([domain.value[1] + maxDiff, domain.value[1], domain.value[1] - maxDiff]);
    }
  }
  function getSlotId(source: string, slot: string, direction: "IN" | "OUT"): number {
    const id = nodeIds.value![source];
    const node = editor.value!.getNodeFromId(id);
    const module = mg.value!.modules.filter(m => m.name === node.name)[0];
    const module_slot = module.slots.filter(s => s.type === direction);
    return module_slot.map(s => s.name).indexOf(slot);
  }
  function getSvgForCall(c: ModuleGraphCall): SVGElement | null {
    const id_output = nodeIds.value![c.sourceModule];
    const node_output = editor.value!.getNodeFromId(id_output);
    const output_slot_id = getSlotId(c.sourceModule, c.sourceSlot, "OUT");

    const id_input = nodeIds.value![c.targetModule];
    const node_input = editor.value!.getNodeFromId(id_input);
    const input_slot_id = getSlotId(c.targetModule, c.targetSlot, "IN");

    return document.querySelector<SVGElement>(
      `svg.connection.node_in_node-${node_input.id}.node_out_node-${node_output.id}.output_${
        output_slot_id + 1
      }.input_${input_slot_id + 1}`
    );
  }
  function layoutGraph(graph: DrawflowExport): DrawflowExport {
    const g = new graphlib.Graph({directed: true, multigraph: true});
    g.setGraph({rankdir: "LR", ranker: "longest-path", ranksep: 150});

    const exported = graph;
    const df = exported.drawflow.Home;
    for (const key of Object.keys(df.data)) {
      const node = df.data[key];
      const el = document.querySelector<HTMLDivElement>(`#node-${node.id}`)!;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      g.setNode(node.name, {label: node.class, width: w, height: h});
    }

    mg.value!.calls.forEach(c =>
      g.setEdge(
        c.sourceModule,
        c.targetModule,
        {
          labelpos: "c",
          parent: c.parent
        },
        c.parent
      )
    );

    dagre.default.layout(g);

    for (const key of Object.keys(df.data)) {
      const node = df.data[key];
      const g_node = g.node(node.name);
      node.pos_x = g_node.x;
      node.pos_y = g_node.y;
    }

    return exported;
  }
  function pinReference(): void {
    referencePinned.value = !referencePinned.value;
  }
  function selectCall(drawflowLink: ConnectionEvent): void {
    const c: ModuleGraphCall = getCallFromLink(drawflowLink);
    if (Object.keys(c.time).length > 0) {
      moduleGraphStore.toggleCall(c);
      if (!referencePinned.value) {
        reference.value = c.parent;
        colorCalls();
      }
    }
  }
  function updateColorLegend(): void {
    const minTickValue = domain.value[0];
    const midTickValue = domain.value[1];
    const maxTickValue = domain.value[2];
    const extraTicks: number[] = [];
    const tickFormatter = (value: number): string => tickLabels.get(value)!;
    const tickLabels = new Map<number, string>();
    // (value / 1000000)
    tickLabels.set(minTickValue, `-${(Math.abs(midTickValue - minTickValue) / 1000000).toFixed(2)} ms`);
    tickLabels.set(midTickValue, `${(midTickValue / 1000000).toFixed(2)} ms`);
    if (!tickLabels.has(maxTickValue)) {
      tickLabels.set(maxTickValue, `+${(Math.abs(maxTickValue - midTickValue) / 1000000).toFixed(2)} ms`);
    }

    const s = getCallScale();
    let ticks = 3;
    let tickValues = [maxTickValue, minTickValue];
    if (minTickValue === midTickValue) {
      // ref is lowest value -> everything else is more expensive -> use red scale
      ticks = 2;
      tickValues = [maxTickValue, midTickValue];
    } else if (midTickValue === maxTickValue) {
      // ref is highest value -> everything else is cheaper -> use blue scale
      ticks = 2;
      tickValues = [midTickValue, minTickValue];
    } else {
      extraTicks.push(midTickValue);
    }

    if (customTick.value > -1) {
      ticks += 1;
      extraTicks.push(customTick.value);
      if (customTick.value > midTickValue) {
        tickLabels.set(customTick.value, `+${((customTick.value - midTickValue) / 1000000).toFixed(2)} ms`);
      } else {
        tickLabels.set(customTick.value, `-${((midTickValue - customTick.value) / 1000000).toFixed(2)} ms`);
      }
    }

    const l: SVGElement = Legend(s, {
      ticks: ticks,
      tickValues: tickValues,
      tickFormat: tickFormatter,
      extraTicks: extraTicks
    });
    document.querySelector<HTMLDivElement>("div.colorLegend")!.replaceChildren(l);
  }
</script>

<template>
  <div id="canvas">
    <div id="drawflowLegend">
      <form>
        <div class="row mb-2">
          <div class="col">
            <div class="form-floating">
              <select
                id="referenceSelect"
                v-model="reference"
                class="form-select"
                :disabled="referencePinned"
                @change="decideWhatToDo('REF')"
              >
                <option v-for="r in references" :key="r" :value="r">
                  {{ r }}
                </option>
              </select>
              <label for="referenceSelect">Reference</label>
            </div>
          </div>
          <div class="col-auto">
            <button type="button" class="btn btn-secondary" :disabled="mode === 'DIFF'" @click="pinReference()">
              <i :class="{'bi bi-pin-angle': !referencePinned, 'bi bi-pin-fill': referencePinned}" />
            </button>
          </div>
        </div>
        <div class="row mb-2">
          <div class="col">
            <div class="form-floating">
              <select id="metricSelect" v-model="metric" class="form-select">
                <option v-for="m in metrics" :key="m.key" :value="m.key">
                  {{ m.value }}
                </option>
              </select>
              <label for="metricSelect">Metric</label>
            </div>
          </div>
        </div>
      </form>
      <div class="row">
        <div class="col">Color Legend</div>
      </div>
      <div class="row" v-if="mode === 'SINGLE'">
        <div class="col">
          <span class="badge rd">Red</span>
          call is more expensive than Reference.
        </div>
      </div>
      <div class="row" v-if="mode === 'SINGLE'">
        <div class="col">
          <span class="badge bu">Blue</span>
          call is cheaper than Reference.
        </div>
      </div>
      <div class="row" v-if="mode === 'DIFF'">
        <div class="col">
          <span class="badge rd">Red</span>
          call is more expensive in Reference ({{ reference }}).
        </div>
      </div>
      <div class="row" v-if="mode === 'DIFF'">
        <div class="col">
          <span class="badge bu">Blue</span>
          call is more expensive in Variant (Frame: {{ secondFrame }}).
        </div>
      </div>
      <div class="row">
        <div class="col">
          <div class="colorLegend" />
        </div>
      </div>
    </div>
    <div id="frameViewer">
      <h3 v-if="currentFrame > -1 && secondFrame === -1">
        Graph at
        <span class="label first">Frame {{ currentFrame }}</span>
      </h3>
      <h3 v-if="currentFrame > -1 && secondFrame > -1">
        Diff of
        <span class="label first">Frame {{ currentFrame }}</span>
        (Reference) x
        <span class="label second">Frame {{ secondFrame }}</span>
        (Variant)
      </h3>
    </div>
    <div ref="drawflowEl" id="drawflow" />
  </div>
</template>

<style lang="scss">
  @import "./assets/drawflow.scss";

  #canvas {
    flex: 1 0 650px;
    position: relative;
  }

  #drawflowLegend {
    position: absolute;
    top: 1em;
    left: 1em;
    z-index: 2;
  }

  #frameViewer {
    position: absolute;
    top: 1em;
    right: 1em;
    z-index: 2;
    .label {
      color: white;
      padding: 0.1em 1em;
      text-align: right;
      &.first {
        background-color: var(--bs-primary);
      }
      &.second {
        background-color: var(--bs-secondary);
      }
    }
  }

  #drawflow {
    width: 100%;
    height: 100%;
    position: relative;
    z-index: 1;
  }

  .colorLegend {
    padding-left: 2rem;
  }

  .drawflow {
    .drawflow-node {
      width: auto;
      min-width: 160px;
      background-color: transparent;
      border: none;
      border-radius: 0;
      padding: 0;

      .output {
        background-color: #162842;
        border: 2px solid #535353;
      }

      .input {
        background-color: #162842;
        border: 2px solid #535353;
      }
    }
  }

  span.rd {
    background-color: #ac202f;
    color: white;
  }
  span.bu {
    background-color: #053061;
    color: white;
  }

  .drawflow_content_node {
    display: flex;
    &.FIRST {
      header {
        background-color: var(--bs-danger);
      }
    }

    &.SECOND {
      header {
        background-color: var(--bs-success);
      }
    }

    &.BOTH {
      header {
        background-color: var(--bs-warning);
      }
    }

    &.UNCHANGED {
      header {
        background-color: var(--bs-primary);
      }
    }
  }

  path.selected {
    stroke-width: 15px !important;
  }
</style>
