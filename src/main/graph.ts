import {
  Module,
  ModuleGraph,
  ModuleGraphCall,
  ModuleParamDiff,
  Metric,
  ModuleParameters,
  PerfLogRow,
  Slot
} from "@types";

type AnnotateOpts = {
  perf_log: PerfLogRow[];
  frame: number;
  metric: Metric;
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
function unpad(input: string, n = 1): string {
  const result = input;
  return result.substring(n, result.length - n);
}

export default class Graph {
  private modules: Module[];
  private calls: ModuleGraphCall[];
  private min_val = 0.0;
  private max_val = 0.0;

  constructor(definition: string) {
    const result = this.parse(definition);
    this.modules = result.modules;
    this.calls = result.calls;
  }

  public asModuleGraph(annotateOpts: AnnotateOpts): ModuleGraph {
    this.annotate(annotateOpts);
    return {
      calls: this.calls,
      modules: this.modules,
      self_time_max: this.max_val,
      self_time_min: this.min_val
    } as ModuleGraph;
  }

  private static getParameterDiff(first: ModuleParameters, second: ModuleParameters): ModuleParamDiff[] {
    const result: ModuleParamDiff[] = [];

    // Create a map of current parameter values
    const currentValues = new Map<string, string>();

    // Parameters can be nested
    Object.entries(first).forEach(([key, val]) => {
      if (typeof val === "string") {
        currentValues.set(key, val);
      } else if (typeof val === "object") {
        Object.entries(val).forEach(([subkey, subval]) => {
          currentValues.set(`${key}::${subkey}`, subval);
        });
      }
    });

    // find changed parameters
    Object.entries(second).forEach(([key, val]) => {
      if (typeof val === "string") {
        const oldValue = currentValues.get(key)!;
        if (oldValue !== val) {
          result.push({
            name: key,
            oldValue: oldValue,
            newValue: val
          });
        }
      } else if (typeof val === "object") {
        Object.entries(val).forEach(([subkey, subval]) => {
          const oldValue = currentValues.get(`${key}::${subkey}`)!;
          if (oldValue !== subval) {
            result.push({
              name: `${key}::${subkey}`,
              oldValue: oldValue,
              newValue: subval
            });
          }
        });
      }
    });

    return result;
  }

  public static diff(
    first: number,
    first_g: ModuleGraph,
    second: number,
    second_g: ModuleGraph,
    perf_log: PerfLogRow[]
  ): ModuleGraph {
    const supergraph = {} as ModuleGraph;
    supergraph.calls = first_g.calls;
    supergraph.calls.forEach(call => (call.isin = "FIRST"));

    second_g.calls.forEach((call: ModuleGraphCall) => {
      // Find all calls from first graph that have the same parent as `call`.
      const references = supergraph.calls.filter(c => c.parent === call.parent);

      // If call exists in both graphs
      if (references.length === 1) {
        const reference = references[0];

        // In case there is no performance data just mark it as existing in both and leave diff undefined.
        if (Object.keys(reference.time).length === 0) {
          reference.isin = "BOTH";
        } else {
          // find the matching callback
          const variant = perf_log.find(
            plr =>
              plr.api === reference.time[first].api &&
              plr.frame === second &&
              plr.parent === reference.parent &&
              plr.name === reference.time[first].name
          );

          // and subtract times if found
          if (
            variant !== undefined &&
            Object.keys(reference.time).includes(`${first}`) &&
            Object.keys(call.time).includes(`${second}`)
          ) {
            reference.isin = "BOTH";
            reference.diff = {
              total_time: variant.total_time - reference.time[first].total_time,
              self_time: variant.self_time - reference.time[first].self_time
            };
          }
        }
      } else if (references.length === 0) {
        call.isin = "SECOND";
        supergraph.calls.push(call);
      }
    });

    // Calculate absolute diff for calls that exist only in one variant (first or second)
    ["FIRST", "SECOND"].forEach(isin => {
      supergraph.calls
        .filter(c => c.isin === isin)
        .forEach(c => {
          const frame = isin === "FIRST" ? first : second;

          if (Object.keys(c.time).length === 0) {
            // No performance data available -> do nothing
            return;
          }

          const plr = perf_log.filter(
            plr =>
              plr.frame === frame &&
              plr.api === c.time[frame].api &&
              plr.name === c.time[frame].name &&
              plr.parent === c.parent
          );

          // for reference we want a positive, and for variant a negative absolute value
          // deleted == isin first == cheaper == negative value == blue
          // added == isin second == more expensive == positive value == red
          const factor = isin === "FIRST" ? -1 : 1;

          c.diff = {
            total_time: factor * Math.max(...plr.map(r => r.total_time)),
            self_time: factor * Math.max(...plr.map(r => r.self_time))
          };
        });
    });

    // supergraph.calls
    //   .filter(c => c.isin === "FIRST")
    //   .forEach(c => {
    //     const plr = perf_log.filter(
    //       plr =>
    //         plr.frame === first &&
    //         plr.api === c.time[first].api &&
    //         plr.name === c.time[first].name &&
    //         plr.parent === c.parent
    //     );
    //     const reference = {
    //       total_time: Math.max(...plr.map(r => r.total_time)),
    //       self_time: Math.max(...plr.map(r => r.self_time))
    //     };
    //     const variant = {
    //       total_time: 0.0,
    //       self_time: 0.0
    //     };
    //     c.diff = {
    //       total_time: reference.total_time - variant.total_time,
    //       self_time: reference.self_time - variant.self_time
    //     };
    //   });

    // supergraph.calls
    //   .filter(c => c.isin === "SECOND")
    //   .forEach(c => {
    //     const plr = perf_log.filter(
    //       plr =>
    //         plr.frame === second &&
    //         plr.api === c.time[second].api &&
    //         plr.name === c.time[second].name &&
    //         plr.parent === c.parent
    //     );
    //     const reference = {
    //       total_time: 0.0,
    //       self_time: 0.0
    //     };
    //     const variant = {
    //       total_time: Math.max(...plr.map(r => r.total_time)),
    //       self_time: Math.max(...plr.map(r => r.self_time))
    //     };
    //     c.diff = {
    //       total_time: reference.total_time - variant.total_time,
    //       self_time: reference.self_time - variant.self_time
    //     };
    //   });

    supergraph.modules = first_g.modules;
    supergraph.modules.forEach(module => (module.isin = "FIRST"));

    second_g.modules.forEach(module => {
      const oldValue = supergraph.modules.filter(m => m.name === module.name);
      if (oldValue.length === 1) {
        oldValue[0].isin = "BOTH";
        oldValue[0].diff = Graph.getParameterDiff(oldValue[0].parameters, module.parameters);

        // slots only appear in the log when used -> add missing slots
        module.slots.forEach(slot => {
          if (!oldValue[0].slots.map(s => s.name).includes(slot.name)) {
            oldValue[0].slots.push(slot);
          }
        });
      } else if (oldValue.length === 0) {
        module.isin = "SECOND";
        supergraph.modules.push(module);
      }
    });

    return supergraph;
  }

  /**
   * Mutates the graph to include performance data for frame `frame`.
   * @param opts Config options.
   */
  private annotate(opts: AnnotateOpts): void {
    const perf_log = opts.perf_log;
    const frame = opts.frame;
    const metric = opts.metric;
    const performance_data = perf_log.filter(row => row.frame === opts.frame);

    // to prevent nans, coerce to 0.0 in case `performance_data` is empty
    const frame_data = performance_data.filter(r => r.frame === frame).map(r => r[metric]);
    this.min_val = Math.max(0.0, Math.min(...frame_data));
    this.max_val = Math.max(0.0, Math.max(...frame_data));

    for (const call of this.calls) {
      const perf_current = performance_data.filter(row => row.frame === frame && row.parent === call.parent);
      if (perf_current.length > 0) {
        perf_current.sort((a, b) => b[metric] - a[metric]); // sort by self time DESC: highest self time comes first
        const mexp_call = perf_current[0]; // most expensive call for this parent in this frame
        call.time[frame] = {
          api: mexp_call.api,
          name: mexp_call.name,
          total_time: mexp_call.total_time,
          self_time: mexp_call.self_time
        };
      } else {
        // This branch only occurs if there is absolutely no performance data for the call in the current frame.
        // Example: '::ParallelCoordinatesRenderer2D1::writeFlagStorage->::Selection::writeFlags'
        call.time = {};
      }
    }
  }

  private parse(definition: string): ModuleGraph {
    const modules = [] as Module[];
    const calls = [] as ModuleGraphCall[];
    const view = {name: "initial", moduleName: "initial"} as View;

    for (const line of definition.split("\n")) {
      if (line === "") {
        continue;
      }

      const call_name = line.substring(0, line.indexOf("("));
      // FIXME: in case there is "(" but no ")" params does not contain what you might think
      const p_start = line.indexOf("(") + 1;
      const p_end = line.lastIndexOf(")") > p_start ? line.lastIndexOf(")") : undefined;
      const params = line.substring(p_start, p_end);

      switch (call_name) {
        case "mmCheckVersion": {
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
          const module: Module = {
            name: m_name,
            type: m_type,
            x: 0,
            y: 0,
            slots: [] as Slot[],
            parameters: {}
          };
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

          const call: ModuleGraphCall = {
            type: c_type,
            sourceModule: source_module.name,
            sourceSlot: source_slot,
            targetModule: target_module.name,
            targetSlot: target_slot,
            parent: `::${source_module.name}::${source_slot}->::${target_module.name}::${target_slot}`,
            time: {}
          };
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
            const group = module.parameters[group_name] as Record<string, string>;
            group[parameter_name] = value;
          }
          break;
        }
        case "mmSetGUIState": {
          const value = unpad(params, 3);
          const obj = JSON.parse(value);
          const obj_modules = Object.entries(obj.GraphStates.Project.Modules);
          for (const [obj_name, obj_module] of obj_modules) {
            const pos = (obj_module as Record<string, number[]>).graph_position;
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
