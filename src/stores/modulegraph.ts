import {defineStore} from "pinia";
import type {Call, ModuleGraph, GlobalREST, GlobalPerformances, Events, Event, GraphDiff, History} from "@/types";
import ky from "ky";
import PQueue from "p-queue";

export const API_URL = import.meta.env.VITE_API_URL;
const q = new PQueue({concurrency: 4});

interface ModuleGraphStore {
  API_URL: string;
  moduleGraph: ModuleGraph;
  lineHeight: number;
  boxWidth: number;
  selectedCalls: Set<string>;
  currentFrame: number;
  currentEvent: Event;
  secondFrame: number;
  secondEvent: Event;
  globalData: GlobalPerformances;
  globalMaxVal: number;
  events: Events;
  diff: GraphDiff;
  panelDefaultOptions: {};
  ssim: {[key: number]: number};
  history: History[];
}

export const useModuleGraphStore = defineStore("modulegraph", {
  state: () => {
    return {
      moduleGraph: {},
      lineHeight: 50,
      boxWidth: 200,
      selectedCalls: new Set<string>(),
      currentFrame: -1,
      currentEvent: {} as Event,
      secondFrame: -1,
      secondEvent: {} as Event,
      globalData: {},
      globalMaxVal: 1.0,
      events: {},
      diff: {} as GraphDiff,
      ssim: {},
      history: [] as History[],
      panelDefaultOptions: {
        contentSize: {
          width: "640px",
          height: "360px"
        },
        headerControls: {
          close: "remove",
          maximize: "remove"
        },
        setStatus: "normalized",
        theme: "bootstrap-dark filleddark"
      } as {}
    } as ModuleGraphStore;
  },
  actions: {
    clearQueue() {
      console.log("Queue received clear signal.");
      q.clear();
    },
    deselectSecond() {
      this.secondFrame = -1;
      this.secondEvent = {} as Event;
      this.diff = {} as GraphDiff;
    },
    async loadDiff(first: number, second: number) {
      q.add(
        () => {
          ky.get(`${API_URL}/diff/${first}/${second}`)
            .json<GraphDiff>()
            .then(data => {
              // this.loadFrame(first);
              this.loadFrame(second, "SECOND");
              this.diff = data!;
              this.ssim[second] = data!.ssim;
            });
        },
        {priority: 1}
      );
    },
    async loadFrame(frame: number, slot: "FIRST" | "SECOND" = "FIRST") {
      q.add(
        () => {
          ky.get(`${API_URL}/frame/${frame}`)
            .json<ModuleGraph>()
            .then(data => {
              if (slot === "FIRST") {
                this.currentFrame = frame;

                const newEvent = Object.values(data!.event)[0];
                if (this.currentEvent.frame !== newEvent.frame) {
                  this.currentEvent = newEvent;
                }

                this.moduleGraph = data!;
              } else if (slot === "SECOND") {
                this.secondFrame = frame;
                this.secondEvent = Object.values(data!.event)[0];
              }
            });
        },
        {priority: 1}
      );
    },
    async loadGlobalData() {
      q.add(
        () => {
          ky.get(`${API_URL}/global`)
            .json<GlobalREST>()
            .then(data => {
              this.globalData = data!["global"]!;
              this.events = data!["events"]!;
              this.globalMaxVal = data!["max_val"]!;
            });
        },
        {priority: 1}
      );
    },
    async loadSsim() {
      this.ssim = {};
      const allEvents: number[] = [];
      Object.keys(this.events).forEach(key => {
        allEvents.push(this.events[key].frame);
      });

      const cut = allEvents.indexOf(this.currentEvent.frame);
      const top = allEvents.slice(0, cut).reverse();
      const bottom = allEvents.slice(cut); // includes current event

      let i = 0;
      const list = [];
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
        q.add(() => this.getSSIM(this.currentEvent.frame, s).then(value => (this.ssim[s] = value)), {priority: 0})
      );
    },
    async getSSIM(first: number, second: number) {
      return ky.get(`${API_URL}/ssim/${first}/${second}`).json<number>();
    },
    selectCall(call: Call) {
      if (this.selectedCalls.has(call.parent)) {
        this.selectedCalls.delete(call.parent);
      } else {
        this.selectedCalls.add(call.parent);
      }
    }
  }
});
