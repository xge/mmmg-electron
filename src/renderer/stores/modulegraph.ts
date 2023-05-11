import {defineStore} from "pinia";
import type {EventRow, GlobalData, ModuleGraph} from "~shared/types";
import PQueue from "p-queue";

const q = new PQueue({concurrency: 4});

export const useModuleGraphStore = defineStore("modulegraph", {
  state: () => {
    return {
      currentFrame: -1,
      currentEvent: {} as EventRow,
      diff: {},
      events: {} as EventRow[],
      globalData: {} as GlobalData,
      globalMaxVal: 1.0,
      loading: false,
      moduleGraph: {} as ModuleGraph,
      secondFrame: -1,
      secondEvent: {} as EventRow,
      ssim: {} as {[key: number]: number}
    };
  },
  actions: {
    clearQueue() {
      console.log("Queue received clear signal.");
      q.clear();
    },
    deselectSecond() {
      this.secondFrame = -1;
      this.secondEvent = {} as EventRow;
      this.diff = {};
    },
    async getGlobalData() {
      this.loading = true;
      window.electron.getGlobalData().then(data => {
        this.globalData = data.global;
        this.events = data.events;
        this.globalMaxVal = data.max_val;
        this.loading = false;
      });
    },
    async loadDiff(first: number, second: number) {
      console.log(first, second);
    },
    async loadFrame(frame: number, slot: "FIRST" | "SECOND" = "FIRST") {
      this.loading = true;
      window.electron.getFrameData(frame).then(mg => {
        if (slot === "FIRST") {
          this.currentFrame = frame;

          const newEvent = mg.event;
          if (this.currentEvent.frame !== newEvent.frame) {
            this.currentEvent = newEvent;
          }

          this.moduleGraph = mg;
        } else if (slot === "SECOND") {
          this.secondFrame = frame;
          this.secondEvent = mg.event;
        }
        this.loading = false;
      });
    },
    async loadSsim() {
      this.loading = true;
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

      const ssim_promises = [] as any[];
      list.forEach(s =>
        ssim_promises.push(() =>
          window.electron.getSsim(this.currentEvent.frame, s).then(value => (this.ssim[s] = value))
        )
      );
      q.addAll<number>(ssim_promises).then(() => (this.loading = false));
    }
  }
});
