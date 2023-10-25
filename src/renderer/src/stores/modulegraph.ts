import {defineStore} from "pinia";
import type {Annotations, EventRow, GlobalData, GraphDiff, Module, ModuleGraph, ModuleGraphCall, Metric} from "@types";
import PQueue from "p-queue";

export const q = new PQueue({concurrency: 8});

export const useModuleGraphStore = defineStore("modulegraph", {
  state: () => {
    return {
      annotations: {
        tracks: [
          {
            name: "Dataset",
            color: "#ff0000",
            ranges: [
              {
                start: 0,
                end: 7191,
                label: "Balken"
              },
              {
                start: 7192,
                end: 13721,
                label: "Drops"
              },
              {
                start: 13722,
                end: 39451,
                label: "iris"
              }
            ]
          },
          {
            name: "Resolution",
            color: "#00ff00",
            ranges: [
              {
                start: 0,
                end: 1573,
                label: "480"
              },
              {
                start: 1574,
                end: 3040,
                label: "720"
              },
              {
                start: 3041,
                end: 4508,
                label: "1080"
              },
              {
                start: 4509,
                end: 5952,
                label: "1440"
              },
              {
                start: 5953,
                end: 7191,
                label: "2160"
              }
            ]
          },
          {
            name: "Amort Level",
            color: "#0000ff",
            ranges: [
              {start: 1, end: 100, label: "a=Off"},
              {start: 101, end: 127, label: "a=2"},
              {start: 128, end: 184, label: "a=3"},
              {start: 185, end: 283, label: "a=4"},
              {start: 284, end: 436, label: "a=5"},
              {start: 437, end: 655, label: "a=6"},
              {start: 656, end: 952, label: "a=7"},
              {start: 953, end: 1573, label: "a=8"}
            ]
          }
        ]
      } as Annotations,
      currentFrame: -1,
      currentEvent: {} as EventRow,
      datadir: "",
      diff: {} as GraphDiff,
      events: {} as EventRow[],
      globalData: {} as GlobalData,
      globalMaxVal: 1.0,
      loading: false,
      metric: "self_time" as Metric,
      metrics: [
        {key: "self_time", value: "Self time"},
        {key: "total_time", value: "Total time"}
      ],
      moduleGraph: {} as ModuleGraph,
      panelDefaultOptions: {
        border: "medium solid --bs-secondary",
        contentSize: {
          width: "640px",
          height: "360px"
        },
        headerControls: {
          smallify: "remove",
          maximize: "remove"
        },
        setStatus: "normalized",
        theme: "bootstrap-dark filleddark"
      } as object,
      showFullscreenImage: false,
      secondFrame: -1,
      secondEvent: {} as EventRow,
      selectedCalls: new Set<string>(),
      selectedParamDiffs: new Set<string>(),
      ssim: {} as {[key: number]: number}
    };
  },
  actions: {
    clearQueue() {
      console.log("Queue received clear signal.");
      q.clear();
    },
    deselectSecond() {
      this.loadFrame(this.currentFrame, "FIRST").then(() => {
        this.secondFrame = -1;
        this.secondEvent = {} as EventRow;
        this.diff = {} as GraphDiff;
      });
    },
    async getGlobalData() {
      this.loading = true;
      q.add(window.api.getGlobalData, {priority: 1}).then(data => {
        this.globalData = data!.global;
        this.events = data!.events;
        this.globalMaxVal = data!.max_val;
        this.loading = false;
      });
    },
    async loadDiff(first: number, second: number) {
      q.add(() => window.api.getDiff(first, second, this.metric), {priority: 1}).then(graphDiff => {
        this.loadFrame(second, "SECOND");
        this.diff = graphDiff!;
        this.ssim[second] = graphDiff!.ssim;
      });
    },
    async loadFrame(frame: number, slot: "FIRST" | "SECOND" = "FIRST") {
      q.add(() => window.api.loadFrameData(frame, this.metric), {priority: 1}).then(mg => {
        if (slot === "FIRST") {
          this.currentFrame = frame;

          const newEvent = mg!.event!;
          if (this.currentEvent.frame !== newEvent.frame) {
            this.currentEvent = newEvent;
          }

          this.moduleGraph = mg!;
        } else if (slot === "SECOND") {
          this.secondFrame = frame;
          this.secondEvent = mg!.event!;
        }
      });
    },
    async loadSsim() {
      this.ssim = [];
      const allEvents: number[] = this.events.map(event => event.frame);

      const cut = allEvents.indexOf(this.currentEvent.frame);
      const top = allEvents.slice(0, cut).reverse();
      const bottom = allEvents.slice(cut);

      let i = 0;
      const list: number[] = [];
      while (i <= Math.max(top.length, bottom.length)) {
        if (top[i] !== undefined) {
          list.push(top[i]);
        }
        if (bottom[i] !== undefined) {
          list.push(bottom[i]);
        }
        i++;
      }
      list.forEach(s =>
        q.add(() => window.api.getSsim(this.currentEvent.frame, s).then(value => (this.ssim[s] = value)), {
          priority: 0
        })
      );
    },
    deselectCall(call: ModuleGraphCall) {
      this.selectedCalls.delete(call.parent);
    },
    toggleCall(call: ModuleGraphCall) {
      if (this.selectedCalls.has(call.parent)) {
        this.selectedCalls.delete(call.parent);
      } else {
        this.selectedCalls.add(call.parent);
      }
    },
    deselectParamDiff(module: Module) {
      this.selectedParamDiffs.delete(module.name);
    },
    toggleParamDiff(module: Module) {
      if (this.selectedParamDiffs.has(module.name)) {
        this.selectedParamDiffs.delete(module.name);
      } else {
        this.selectedParamDiffs.add(module.name);
      }
    }
  },
  getters: {
    tracks(state) {
      return state.annotations.tracks;
    },
    trackNames(state) {
      return state.annotations.tracks.map(t => t.name);
    }
  }
});
