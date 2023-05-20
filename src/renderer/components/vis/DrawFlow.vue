<script lang="ts">
import Legend from "./assets/Legend.js";
import CallPanel from "./CallPanel.vue";
import DrawFlowModule from "./DrawFlowModule.vue";
import * as dagre from "@pintora/dagre";
import * as graphlib from "@pintora/graphlib";
import * as d3 from "d3";
import type {ConnectionEvent} from "drawflow";
import Drawflow from "drawflow";
import {defineComponent, getCurrentInstance, h, markRaw, render} from "vue";
import type {ModuleGraphCall, Time} from "~shared/types";
import {useModuleGraphStore} from "../../stores/modulegraph";

type LabelPoint = {x: number; y: number};

type EdgeLabel = {
  parent: string;
  labelPoint: LabelPoint;
};

export default defineComponent({
  setup() {
    const moduleGraphStore = useModuleGraphStore();
    return {moduleGraphStore};
  },
  components: {
    CallPanel
  },
  data: () => ({
    callScale: (temp: number, domain: number[]): string => {
      if (domain[0] === domain[1]) {
        // ref is lowest value -> everything else is more expensive -> use red scale
        const s = d3
          .scaleLinear<string>()
          .domain([domain[1], domain[2]])
          .range(["rgb(103, 0, 31)", "rgb(242, 239, 238)"]);
        return s(temp);
      }
      if (domain[1] === domain[2]) {
        // ref ist highest value -> everything else is cheaper -> use blue scale
        const s = d3
          .scaleLinear<string>()
          .domain([domain[0], domain[1]])
          .range(["rgb(242, 239, 238)", "rgb(5, 48, 97)"]);
        return s(temp);
      } else {
        // we need a diverging scale
        const s = d3.scaleDiverging(d3.interpolateRdBu).domain([domain[2], domain[1], domain[0]]);
        return s(temp);
      }
    },
    editor: {} as Drawflow,
    labelPoints: [] as EdgeLabel[],
    minimap: {},
    nodeIds: {} as {[key: string]: number},
    callIds: [] as {parent: string; outputNodeId: string; inputNodeId: string; outputName: string; inputName: string}[],
    reference: -1.0,
    references: [] as {key: string; value: number}[]
  }),
  computed: {
    calls() {
      return this.moduleGraphStore.selectedCalls;
    },
    moduleGraph() {
      return this.moduleGraphStore.moduleGraph;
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
    this.editor.on("nodeSelected", nodeId => this.selectModule(nodeId));
    this.editor.on("connectionSelected", link => this.selectCall(link));
  },
  watch: {
    moduleGraph() {
      this.editor.clear();
      this.moduleGraphStore.selectedCalls.clear();
      this.references = [];

      for (const mod of this.moduleGraph.modules) {
        const OUT = mod.slots.filter(s => s.type === "OUT");
        const IN = mod.slots.filter(s => s.type === "IN");

        this.editor.registerNode(mod.name, markRaw(DrawFlowModule), {mod: mod}, {});
        const n = this.editor.addNode(mod.name, IN.length, OUT.length, mod.x, mod.y, mod.type, {}, mod.name, "vue");
        this.nodeIds[mod.name] = n;
      }

      for (const c of this.moduleGraph.calls) {
        const id_output = this.nodeIds[c.sourceModule];
        const node_output = this.editor.getNodeFromId(id_output);
        const module_output = this.moduleGraphStore.moduleGraph.modules.filter(m => m.name === node_output.name)[0];
        const module_output_slots_out = module_output.slots.filter(s => s.type === "OUT");
        const output_slot_id = module_output_slots_out.map(s => s.name).indexOf(c.sourceSlot);

        const id_input = this.nodeIds[c.targetModule];
        const node_input = this.editor.getNodeFromId(id_input);
        const module_input = this.moduleGraphStore.moduleGraph.modules.filter(m => m.name === node_input.name)[0];
        const module_input_slots_in = module_input.slots.filter(s => s.type === "IN");
        const input_slot_id = module_input_slots_in.map(s => s.name).indexOf(c.targetSlot);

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
        this.references.push({key: c.parent, value: c.temp});
      }

      this.reference = Math.max(...this.references.map(r => r.value));
      this.layoutGraph();
    },
    reference() {
      this.colorCalls();
    }
  },
  methods: {
    addCallLabels() {},
    colorCalls() {
      const domain_values = this.moduleGraph.calls.map(call => call.temp);
      let domain = [Math.min(...domain_values), this.reference, Math.max(...domain_values)];
      this.moduleGraph.calls.forEach(c => {
        const svg = this.getSvgForCall(c);
        const color = this.callScale(c.temp, domain);
        if (svg !== null) {
          svg.querySelector("path")!.style.stroke = color;
        }
      });

      this.updateColorLegend(domain);
    },
    getCallFromLink(l: ConnectionEvent): ModuleGraphCall {
      const c = this.callIds.find(
        x =>
          x.outputNodeId === l.output_id &&
          x.inputNodeId == l.input_id &&
          x.outputName === l.output_class &&
          x.inputName === l.input_class
      );
      return this.moduleGraph.calls.find(call => call.parent === c!.parent)!;
    },
    getSvgForCall(c: ModuleGraphCall): SVGElement | null {
      const id_output = this.nodeIds[c.sourceModule];
      const node_output = this.editor.getNodeFromId(id_output);
      const module_output = this.moduleGraphStore.moduleGraph.modules.filter(m => m.name === node_output.name)[0];
      const module_output_slots_out = module_output.slots.filter(s => s.type === "OUT");
      const output_slot_id = module_output_slots_out.map(s => s.name).indexOf(c.sourceSlot);

      const id_input = this.nodeIds[c.targetModule];
      const node_input = this.editor.getNodeFromId(id_input);
      const module_input = this.moduleGraphStore.moduleGraph.modules.filter(m => m.name === node_input.name)[0];
      const module_input_slots_in = module_input.slots.filter(s => s.type === "IN");
      const input_slot_id = module_input_slots_in.map(s => s.name).indexOf(c.targetSlot);

      return document.querySelector<SVGElement>(
        `svg.connection.node_in_node-${node_input.id}.node_out_node-${node_output.id}.output_${
          output_slot_id + 1
        }.input_${input_slot_id + 1}`
      );
    },
    layoutGraph() {
      const g = new graphlib.Graph({directed: true, multigraph: true});
      g.setGraph({rankdir: "LR", nodesep: 150, ranksep: 250, edgesep: 20});

      const exported = this.editor.export();
      const df = exported.drawflow.Home;
      for (const key of Object.keys(df.data)) {
        const node = df.data[key];
        const el = document.querySelector<HTMLDivElement>(`#node-${node.id}`)!;
        const w = el.offsetWidth;
        const h = el.offsetHeight;
        g.setNode(node.name, {label: node.class, width: w, height: h});
      }

      this.moduleGraph.calls.forEach(c =>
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

      this.editor.clear();
      this.editor.import(exported);
      this.colorCalls();
      this.addCallLabels();

      g.nodes().forEach(function (v) {
        console.debug("Node " + v + ": " + JSON.stringify(g.node(v)));
      });

      const that = this;
      g.edges().forEach(function (e) {
        console.debug("Edge " + e.v + " -> " + e.w + ": " + JSON.stringify(g.edge(e)));
        const edge = g.edge(e);
        that.labelPoints.push({
          parent: edge.parent as string,
          labelPoint: edge.labelPoint as LabelPoint
        });
      });
    },
    selectModule(drawflowId: number) {
      const drawflowNode = this.editor.getNodeFromId(drawflowId);
      console.log(drawflowNode);
    },
    selectCall(drawflowLink: ConnectionEvent) {
      const c: ModuleGraphCall = this.getCallFromLink(drawflowLink);
      this.moduleGraphStore.selectCall(c);

      this.reference = c.temp;
      this.colorCalls();
    },
    updateColorLegend(domain: number[]) {
      function getSelftimeByScaledSelftime(scaledSelfTime: number, calls: ModuleGraphCall[]): number {
        const call = calls.filter(call => call.temp === scaledSelfTime)[0];
        const time = Object.values(call.time)[0] as Time;
        if (time === undefined) {
          return 0.0;
        }
        return time.self_time;
      }

      const minTickValue = getSelftimeByScaledSelftime(domain[0], this.moduleGraph.calls);
      const midTickValue = getSelftimeByScaledSelftime(domain[1], this.moduleGraph.calls);
      const maxTickValue = getSelftimeByScaledSelftime(domain[2], this.moduleGraph.calls);
      const tickFormatter = (value: number) => tickLabels.get(value);
      const tickLabels = new Map<number, string>();
      tickLabels.set(domain[0], `-${Math.abs(midTickValue - minTickValue).toFixed(3)} ms`);
      tickLabels.set(domain[1], `${midTickValue.toFixed(3)} ms`);
      if (!tickLabels.has(domain[2])) {
        tickLabels.set(domain[2], `+${Math.abs(maxTickValue - midTickValue).toFixed(3)} ms`);
      }
      // [
      //   `-${Math.abs(midTickValue - minTickValue).toFixed(3)} ms`,
      //   `${midTickValue.toFixed(3)} ms`,
      //   `+${Math.abs(maxTickValue - midTickValue).toFixed(3)} ms`
      // ];

      if (domain[0] === domain[1]) {
        // ref is lowest value -> everything else is more expensive -> use red scale
        const s = d3
          .scaleLinear<string>()
          .domain([domain[2], domain[1]])
          .range(["rgb(103, 0, 31)", "rgb(242, 239, 238)"]);
        const l = Legend(s, {
          ticks: 2,
          tickValues: [domain[2], domain[1]],
          tickFormat: tickFormatter
        }) as SVGSVGElement;
        document.querySelector("div.colorLegend")!.replaceChildren(l);
      } else if (domain[1] === domain[2]) {
        // ref ist highest value -> everything else is cheaper -> use blue scale
        const s = d3
          .scaleLinear<string>()
          .domain([domain[1], domain[0]])
          .range(["rgb(242, 239, 238)", "rgb(5, 48, 97)"]);
        const l = Legend(s, {
          ticks: 2,
          tickValues: [domain[1], domain[0]],
          tickFormat: tickFormatter
        }) as SVGSVGElement;
        document.querySelector("div.colorLegend")!.replaceChildren(l);
      } else {
        const s = d3.scaleDiverging<string>(d3.interpolateRdBu).domain([domain[0], domain[1], domain[2]]);
        console.log(s(domain[0]));
        console.log(s(domain[1]));
        console.log(s(domain[2]));
        const l = Legend(s, {
          ticks: 3,
          tickValues: domain.reverse(),
          tickFormat: tickFormatter
        }) as SVGSVGElement;
        document.querySelector("div.colorLegend")!.replaceChildren(l);
      }
    }
  }
});
</script>

<template>
  <div id="canvas">
    <div id="drawflowLegend">
      Reference:
      <form>
        <select v-model="reference" class="form-select form-select-sm" id="referenceSelect" name="referenceSelect">
          <option v-for="r in references" :value="r.value" :key="r.key">{{ r.key }}</option>
        </select>
      </form>
      Color Legend
      <div class="colorLegend"></div>
    </div>
    <div id="drawflow"></div>
    <CallPanel v-for="call in calls" :key="call" :parent="call" />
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
  top: 1rem;
  left: 1rem;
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
}

.hot {
  box-shadow: 0px 0px 10px 2px var(--bs-red);
}

.cold {
  box-shadow: 0px 0px 10px 2px var(--bs-gray);
}

.neutral {
  box-shadow: 0px 0px 10px 2px var(--bs-blue);
}
</style>
