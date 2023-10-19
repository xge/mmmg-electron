<script lang="ts">
  import Legend from "./assets/Legend.js";

  import DrawFlowModule from "./DrawFlowModule.vue";
  import * as dagre from "@pintora/dagre";
  import * as graphlib from "@pintora/graphlib";
  import * as d3 from "d3";
  import type {ConnectionEvent, DrawflowExport} from "drawflow";
  import Drawflow from "drawflow";
  import {defineComponent, getCurrentInstance, h, render, markRaw} from "vue";
  import type {ModuleGraph, ModuleGraphCall, GraphDiff} from "@types";
  import {useModuleGraphStore} from "@renderer/stores/modulegraph";

  export default defineComponent({
    setup() {
      const moduleGraphStore = useModuleGraphStore();
      return {moduleGraphStore};
    },
    data: () => ({
      editor: {} as Drawflow,
      minimap: {},
      nodeIds: {} as {[key: string]: number},
      customTick: -1,
      callIds: [] as {
        parent: string;
        outputNodeId: string;
        inputNodeId: string;
        outputName: string;
        inputName: string;
      }[],
      domain: [-1, 0, 1],
      reference: "",
      references: [] as string[],
      metricPinned: false,
      mg: {} as ModuleGraph,
      mode: "SINGLE" as "SINGLE" | "DIFF"
    }),
    computed: {
      diff() {
        return this.moduleGraphStore.diff;
      },
      metric: {
        get() {
          return this.moduleGraphStore.metric;
        },
        set(value) {
          this.moduleGraphStore.metric = value;
          if (this.mode === "SINGLE") {
            this.moduleGraphStore.loadFrame(this.moduleGraphStore.currentFrame);
          }
        }
      },
      metrics() {
        return this.moduleGraphStore.metrics;
      },
      moduleGraph() {
        return this.moduleGraphStore.moduleGraph;
      }
    },
    watch: {
      customTick() {
        this.updateColorLegend();
      },
      diff(newVal: GraphDiff) {
        // Prevent re-drawing on de-selection of second event
        if (Object.keys(newVal).length === 0) {
          return;
        }
        this.mode = "DIFF";
        this.mg = this.diff.supergraph;
        this.drawGraph();
        this.references = [`Frame: ${this.moduleGraphStore.currentFrame}`];
        this.reference = this.references[0];
        this.metricPinned = true;
        this.colorCalls();
      },
      metric() {
        this.colorCalls();
      },
      moduleGraph() {
        this.mode = "SINGLE";
        this.mg = this.moduleGraph;
        this.drawGraph();
        this.references = this.mg.calls
          .filter(call => Object.keys(call.time).includes(`${this.moduleGraphStore.currentFrame}`))
          .map(call => call.parent);

        if (!this.metricPinned) {
          this.reference = this.mg.calls
            .filter(call => Object.keys(call.time).includes(`${this.moduleGraphStore.currentFrame}`))
            .sort(
              (a, b) =>
                b.time[this.moduleGraphStore.currentFrame][this.metric] -
                a.time[this.moduleGraphStore.currentFrame][this.metric]
            )[0].parent;
          this.colorCalls();
        }
      },
      reference() {
        this.colorCalls();
      }
    },
    mounted() {
      const vueWrapper = {version: 3, h, render};
      const internalInstance = getCurrentInstance()!;
      internalInstance.appContext.app._context.config.globalProperties.$df = this.editor;

      const id = document.getElementById("drawflow")!;
      this.editor = new Drawflow(id, vueWrapper, internalInstance.appContext.app._context);

      this.editor.start();
      // this.editor.editor_mode = "view";
      this.editor.reroute = true;
      this.editor.reroute_fix_curvature = true;
      this.editor.on("connectionSelected", link => this.selectCall(link));
    },
    methods: {
      colorCalls() {
        /**
         * differenct coloring for single and diff view
         *  - single view: one call as global reference
         *  - diff view: per-call diff is already included in data. domain is [min, 0.0, max]!
         */

        if (this.mode === "SINGLE") {
          const domain_values = this.mg.calls
            .filter(call => Object.keys(call.time).length > 0)
            .map(call => call.time[this.moduleGraphStore.currentFrame][this.metric]);
          const referenceValue = this.mg.calls.find(call => call.parent === this.reference)!;
          this.domain = [
            Math.min(...domain_values),
            referenceValue.time[this.moduleGraphStore.currentFrame][this.metric],
            Math.max(...domain_values)
          ];
          const color = this.getCallScale();
          this.mg.calls.forEach(c => {
            const svg = this.getSvgForCall(c)!;
            if (Object.keys(c.time).includes(`${this.moduleGraphStore.currentFrame}`)) {
              const temp = c.time[this.moduleGraphStore.currentFrame][this.metric];
              svg.querySelector("path")!.style.stroke = color(temp);
              const p = svg.firstChild! as SVGPathElement;
              p.addEventListener("mouseenter", () => (this.customTick = temp));
              p.addEventListener("mouseleave", () => (this.customTick = -1));
            } else {
              svg.querySelector("path")!.style.stroke = "var(--bs-secondary)";
              svg.querySelector("path")!.style.strokeDasharray = "24";
            }
          });

          this.updateColorLegend();
        } else if (this.mode === "DIFF") {
          const domain_values = this.mg.calls
            .filter(call => Object.keys(call).includes("diff"))
            .map(call => call.diff![this.metric]);
          this.domain = [Math.min(...domain_values), 0.0, Math.max(...domain_values)];
          const color = this.getCallScale();
          this.mg.calls.forEach(c => {
            const svg = this.getSvgForCall(c)!;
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
                  const temp = c.diff![this.metric];
                  svg.querySelector("path")!.style.stroke = color(temp);
                  const p = svg.firstChild! as SVGPathElement;
                  p.addEventListener("mouseenter", () => (this.customTick = temp));
                  p.addEventListener("mouseleave", () => (this.customTick = -1));
                } else {
                  svg.querySelector("path")!.style.stroke = "var(--bs-secondary)";
                  svg.querySelector("path")!.style.strokeDasharray = "24";
                }
                break;
              }
            }
          });
          this.updateColorLegend();
        }
      },
      drawGraph() {
        this.editor.clear();
        this.moduleGraphStore.selectedCalls.clear();
        this.references = [];
        this.nodeIds = {};

        for (const mod of this.mg.modules) {
          const OUT = mod.slots.filter(s => s.type === "OUT");
          const IN = mod.slots.filter(s => s.type === "IN");

          this.editor.registerNode(mod.name, markRaw(DrawFlowModule), {mod: mod}, {});
          const n = this.editor.addNode(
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
          this.nodeIds[mod.name] = n;
        }

        for (const c of this.mg.calls) {
          const id_output = this.nodeIds[c.sourceModule];
          const output_slot_id = this.getSlotId(c.sourceModule, c.sourceSlot, "OUT");

          const id_input = this.nodeIds[c.targetModule];
          const input_slot_id = this.getSlotId(c.targetModule, c.targetSlot, "IN");

          // addConnection(id_output, id_input, output_class, input_class)
          this.editor.addConnection(
            `${id_output}`,
            `${id_input}`,
            `output_${output_slot_id + 1}`,
            `input_${input_slot_id + 1}`
          );
          this.callIds.push({
            parent: c.parent,
            outputNodeId: `${id_output}`,
            inputNodeId: `${id_input}`,
            outputName: `output_${output_slot_id + 1}`,
            inputName: `input_${input_slot_id + 1}`
          });
        }

        const layout = this.layoutGraph(this.editor.export());
        this.editor.clear();
        this.editor.import(layout);
      },
      getCallFromLink(l: ConnectionEvent): ModuleGraphCall {
        const c = this.callIds.find(
          x =>
            x.outputNodeId === l.output_id &&
            x.inputNodeId == l.input_id &&
            x.outputName === l.output_class &&
            x.inputName === l.input_class
        );
        return this.mg.calls.find(call => call.parent === c!.parent)!;
      },
      getCallScale() {
        const domain = this.domain;
        if (domain[0] === domain[1]) {
          // ref is lowest value -> everything else is more expensive -> use red scale
          return d3
            .scaleLinear<string>()
            .domain([domain[2], domain[1]])
            .range(["rgb(103, 0, 31)", "rgb(242, 239, 238)"]);
        }
        if (domain[1] === domain[2]) {
          // ref is highest value -> everything else is cheaper -> use blue scale
          return d3
            .scaleLinear<string>()
            .domain([domain[1], domain[0]])
            .range(["rgb(242, 239, 238)", "rgb(5, 48, 97)"]);
        } else {
          // we need a diverging scale
          const maxDiff = Math.max(...domain.map(val => Math.abs(val - domain[1]))); // find biggest difference
          return d3
            .scaleDiverging<string>(d3.interpolateRdBu)
            .domain([domain[1] + maxDiff, domain[1], domain[1] - maxDiff]);
        }
      },
      getSlotId(source: string, slot: string, direction: "IN" | "OUT"): number {
        const id = this.nodeIds[source];
        const node = this.editor.getNodeFromId(id);
        const module = this.mg.modules.filter(m => m.name === node.name)[0];
        const module_slot = module.slots.filter(s => s.type === direction);
        return module_slot.map(s => s.name).indexOf(slot);
      },
      getSvgForCall(c: ModuleGraphCall): SVGElement | null {
        const id_output = this.nodeIds[c.sourceModule];
        const node_output = this.editor.getNodeFromId(id_output);
        const output_slot_id = this.getSlotId(c.sourceModule, c.sourceSlot, "OUT");

        const id_input = this.nodeIds[c.targetModule];
        const node_input = this.editor.getNodeFromId(id_input);
        const input_slot_id = this.getSlotId(c.targetModule, c.targetSlot, "IN");

        return document.querySelector<SVGElement>(
          `svg.connection.node_in_node-${node_input.id}.node_out_node-${node_output.id}.output_${
            output_slot_id + 1
          }.input_${input_slot_id + 1}`
        );
      },
      layoutGraph(graph: DrawflowExport): DrawflowExport {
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

        this.mg.calls.forEach(c =>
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
      },
      pinMetric() {
        this.metricPinned = !this.metricPinned;
      },
      selectCall(drawflowLink: ConnectionEvent) {
        const c: ModuleGraphCall = this.getCallFromLink(drawflowLink);
        if (Object.keys(c.time).length > 0) {
          this.moduleGraphStore.toggleCall(c);
          if (!this.metricPinned) {
            this.reference = c.parent;
            this.colorCalls();
          }
        }
      },
      updateColorLegend() {
        const minTickValue = this.domain[0];
        const midTickValue = this.domain[1];
        const maxTickValue = this.domain[2];
        const extraTicks: number[] = [];
        const tickFormatter = (value: number): string => tickLabels.get(value)!;
        const tickLabels = new Map<number, string>();
        // (value / 1000000)
        tickLabels.set(minTickValue, `-${(Math.abs(midTickValue - minTickValue) / 1000000).toFixed(2)} ms`);
        tickLabels.set(midTickValue, `${(midTickValue / 1000000).toFixed(2)} ms`);
        if (!tickLabels.has(maxTickValue)) {
          tickLabels.set(maxTickValue, `+${(Math.abs(maxTickValue - midTickValue) / 1000000).toFixed(2)} ms`);
        }

        const s = this.getCallScale();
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

        if (this.customTick > -1) {
          ticks += 1;
          extraTicks.push(this.customTick);
          if (this.customTick > midTickValue) {
            tickLabels.set(this.customTick, `+${((this.customTick - midTickValue) / 1000000).toFixed(2)} ms`);
          } else {
            tickLabels.set(this.customTick, `-${((midTickValue - this.customTick) / 1000000).toFixed(2)} ms`);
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
    }
  });
</script>

<template>
  <div id="canvas">
    <div id="drawflowLegend">
      <form>
        <div class="row mb-2">
          <div class="col-11">
            <div class="form-floating">
              <select id="referenceSelect" v-model="reference" class="form-select" :disabled="metricPinned">
                <option v-for="r in references" :key="r" :value="r">
                  {{ r }}
                </option>
              </select>
              <label for="referenceSelect">Reference</label>
            </div>
          </div>
          <div class="col-1">
            <button type="button" class="btn btn-secondary" :disabled="mode === 'DIFF'" @click="pinMetric()">
              <i :class="{'bi bi-pin-angle': !metricPinned, 'bi bi-pin-fill': metricPinned}" />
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
      Color Legend
      <div class="colorLegend" />
    </div>
    <div id="drawflow" />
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
