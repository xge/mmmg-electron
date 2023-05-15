import {ModuleGraph, Module, ModuleGraphCall, PerfLogRow, Slot} from "~shared/types";
import normalize from "array-normalize";

type AnnotateOpts = {
  perf_log: PerfLogRow[];
  frame: number;
  history_size: number;
  threshold: number;
};

type View = {
  name: string;
  moduleName: string;
};

/**
 * Removes first n and last n characters of a string. Useful to strip quotes or parentheses.
 * @param input A padded string.
 * @param n Number of chars to remove. Default: 1.
 * @returns The input without the first n and last n characters.
 */
function unpad(input: string, n: number = 1): string {
  const result = input;
  return result.substring(n, result.length - n);
}

export default class Graph {
  private modules: Module[];
  private calls: ModuleGraphCall[];
  private min_val: number = 0.0;
  private max_val: number = 0.0;

  constructor(definition: string) {
    const result = this.parse(definition);
    this.modules = result.modules;
    this.calls = result.calls;
  }

  public asModuleGraph(annotate: boolean = false, annotateOpts?: AnnotateOpts): ModuleGraph {
    if (annotate) {
      this.annotate(annotateOpts);
    }
    return {
      calls: this.calls,
      modules: this.modules,
      self_time_max: this.max_val,
      self_time_min: this.min_val
    } as ModuleGraph;
  }

  /**
   * Mutates the graph to include performance data for frame `frame` ± `history_size`.
   * @param opts Config options.
   */
  private annotate(opts?: AnnotateOpts) {
    if (!opts) {
      return {} as ModuleGraph;
    }

    const perf_log = opts.perf_log;
    const frame = opts.frame;
    const history_size = opts.history_size;
    const threshold = opts.threshold;

    const start = Math.max(0, frame - history_size);
    const end = frame; // Remember: this is not getHistory(). This is only getTemp()!

    const performance_data = perf_log.filter(
      row => row.frame >= start && row.frame <= end && row.self_time > threshold
    );

    for (const module of this.modules) {
      const module_data = performance_data.filter(
        row => (row.target_module === module.name || row.source_module === module.name) && row.frame < frame
      );

      // temp stores how often a module was active in the given frame range.
      // active == contains a call
      const count = new Set(module_data.map(r => r.frame)).size;
      module.temp = count;
    }

    // to prevent nans, coerce to 0.0 in case `performance_data` is empty
    const frame_data = performance_data.filter(r => r.frame === frame).map(r => r.self_time);
    const frame_data_scaled = normalize(Object.values(frame_data)); // idiomatic js to clone an array??? wtf!
    this.min_val = Math.max(0.0, Math.min(...frame_data));
    this.max_val = Math.max(0.0, Math.max(...frame_data));

    // create temporary lookup for scaled self times
    const fds = new Map<number, number>();
    for (const i in frame_data) {
      fds.set(frame_data[i], frame_data_scaled[i]);
    }

    for (const call of this.calls) {
      const perf_current = performance_data.filter(row => row.frame === frame && row.parent === call.parent);
      if (perf_current.length > 0) {
        perf_current.sort((a, b) => b.self_time - a.self_time); // sort by self time DESC: highest self time comes first
        const mexp_call = perf_current[0]; // most expensive call for this parent in this frame
        call.temp = fds.get(mexp_call.self_time) || 0.0;
        call.time[frame] = {
          api: mexp_call.api,
          name: mexp_call.name,
          total_time: mexp_call.total_time,
          self_time: mexp_call.self_time,
          self_time_scaled: fds.get(mexp_call.self_time)
        };
      }
    }
  }

  private parse(definition: string): ModuleGraph {
    const modules = [] as Module[];
    const calls = [] as ModuleGraphCall[];
    const view = {name: "initial", moduleName: "initial"} as View;

    /* eslint-disable @typescript-eslint/no-unused-vars */
    let version = "HEAD";

    for (const line of definition.split("\n")) {
      if (line === "") {
        continue;
      }

      const call_name = line.substring(0, line.indexOf("("));
      // FIXME: in case there is "(" but no ")" params does not contain what you might think
      const p_start = line.indexOf("(") + 1;
      const p_end = line.indexOf(")") > p_start ? line.indexOf(")") : undefined;
      const params = line.substring(p_start, p_end);

      switch (call_name) {
        case "mmCheckVersion": {
          version = unpad(params);
          break;
        }
        case "mmCreateView": {
          const entries = params.split(",");
          const name = unpad(entries[0]);
          const m_type = unpad(entries[1]);
          const m_name = unpad(entries[2]).split("::")[1];
          view.name = name;
          view.moduleName = m_name;
          const module = {
            name: m_name,
            type: m_type,
            x: 0,
            y: 0,
            slots: [] as Slot[],
            parameters: {},
            temp: 0.0
          } as Module;
          modules.push(module);
          break;
        }
        case "mmCreateModule": {
          const entries = params.split(",");
          const m_type = unpad(entries[0]);
          const m_name = unpad(entries[1]).split("::")[1];
          const module = {
            name: m_name,
            type: m_type,
            x: 0,
            y: 0,
            slots: [] as Slot[],
            parameters: {},
            temp: 0.0
          } as Module;
          modules.push(module);
          break;
        }
        case "mmCreateCall": {
          const entries = params.split(",");
          const c_type = unpad(entries[0]);

          const source = unpad(entries[1]).split("::");
          const source_module = modules.find(m => m.name === source[1])!;
          const source_slot = source[2];

          const target = unpad(entries[2]).split("::");
          const target_module = modules.find(m => m.name === target[1])!;
          const target_slot = target[2];

          const call = {
            type: c_type,
            sourceModule: source_module.name,
            sourceSlot: source_slot,
            targetModule: target_module.name,
            targetSlot: target_slot,
            parent: `::::${source_module.name}::${source_slot}->::::${target_module.name}::${target_slot}`,
            time: {},
            temp: 0.0
          } as ModuleGraphCall;
          calls.push(call);

          const source_slots = source_module.slots.map((slot: Slot) => slot.name);
          if (!source_slots.includes(source_slot)) {
            source_module.slots.push({name: source_slot, type: "OUT"});
          }

          const target_slots = target_module.slots.map((slot: Slot) => slot.name);
          if (!target_slots.includes(target_slot)) {
            target_module.slots.push({name: target_slot, type: "IN"});
          }

          break;
        }
        case "mmSetParamValue": {
          if (params.length === 0) {
            continue;
          }

          // entries is something like "::foo::bar",[=[value]=]
          const entries = params.split("[=[");
          let parameters_str = entries[0];
          // remove the trailing ,
          parameters_str = parameters_str.substring(0, parameters_str.length - 1);
          // remove the quotes
          parameters_str = unpad(parameters_str);
          // parameter_entries = ["", foo, bar], because module starts with ::
          let parameter_entries = parameters_str.split("::");
          // remove empty value
          parameter_entries = parameter_entries.splice(1);

          let value = entries[1];
          value = value.substring(0, value.length - 3);

          if (parameter_entries.length === 2) {
            const module_name = parameter_entries[0];
            const parameter_name = parameter_entries[1];
            const module = modules.find(m => m.name === module_name)!;
            module.parameters[parameter_name] = value;
          } else if (parameter_entries.length === 3) {
            const module_name = parameter_entries[0];
            const group_name = parameter_entries[1];
            const parameter_name = parameter_entries[2];
            const module = modules.find(m => m.name === module_name)!;
            if (!Object.keys(module.parameters).includes(group_name)) {
              module.parameters[group_name] = {};
            }
            const group = module.parameters[group_name] as {[key: string]: any};
            group[parameter_name] = value;
          }
          break;
        }
        case "mmSetGUIState": {
          const value = unpad(params, 3);
          const obj = JSON.parse(value);
          const obj_modules = Object.entries(obj.GraphStates.Project.Modules);
          for (const [obj_name, obj_module] of obj_modules) {
            const pos = (obj_module as {[key: string]: any}).graph_position as number[];
            const begin_module_name = obj_name.lastIndexOf("::") + 2;
            const module = modules.find(m => m.name === obj_name.substring(begin_module_name))!;
            module.x = pos[0];
            module.y = pos[1];
          }
          break;
        }
      }
    }

    return {
      calls: calls,
      modules: modules,
      self_time_min: 0.0,
      self_time_max: 1.0
    };
  }
}
