import {defineStore} from "pinia";
import type {
  Annotations,
  EventRow,
  GlobalData,
  GraphDiff,
  Module,
  ModuleGraph,
  ModuleGraphCall,
  Metric,
  Track,
  FrameRange
} from "@types";
import PQueue from "p-queue";

export const q = new PQueue({concurrency: 8});

export const useModuleGraphStore = defineStore("modulegraph", {
  state: () => {
    return {
      annotations: {
        tracks: [
          {
            name: "Default",
            color: "#28548c",
            ranges: []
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
      ssim: {} as {[key: number]: number},
      trackName: "Default"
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
    async loadSession() {
      this.annotations = await window.api.loadSession();
      this.trackName = this.annotations.tracks[0].name;
    },
    async saveSession() {
      await window.api.saveSession(JSON.stringify(this.annotations));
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
    },
    setAnnotations(value: Annotations) {
      console.log("Store: annotations dirty");
      this.annotations = value;
    },
    getFramesByRange(range: FrameRange): GlobalData {
      return {
        frametime: this.globalData.frametime.filter(ft => ft.frame >= range.start && ft.frame <= range.end),
        frametime_gl: this.globalData.frametime_gl.filter(ft => ft.frame >= range.start && ft.frame <= range.end)
      } as GlobalData;
    },
    getTracksByFrame(frame: number): Track[] {
      const result: Track[] = [];
      this.annotations.tracks.forEach(track => {
        if (track.ranges.some(r => frame >= r.start && frame <= r.end)) {
          result.push({
            color: track.color,
            name: track.name,
            ranges: track.ranges.filter(r => frame >= r.start && frame <= r.end)
          } as Track);
        }
      });
      return result;
    },
    findNextEventForFrame(frame: number): number | undefined {
      return this.events.map(e => e.frame).find(start => start > frame);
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
