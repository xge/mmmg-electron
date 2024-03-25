import * as fs from "node:fs";
import type {Row, GlobalRow, EventRow, Result, GlobalResult, GlobalResultRow, PerfLogRow, CallApiType} from "@types";
import csv from "csv-parser";

const LABEL_DELIMITER = "^";
const EVENT_DELIMITER = "|";

export type LogParser = {
  parse: (path: string) => Promise<Result>;
};

/**
 * Remove unnecessary fields from the CSV line.
 * @param row Complete CSV line.
 * @returns A row containing only `frame`, `parent`, `name`, and `total_time`.
 */
function handleGlobal(row: Row): GlobalRow {
  return {
    frame: row.frame,
    parent: row.parent,
    name: row.name,
    total_time: row.total_time
  };
}

/**
 * Split global performance log into CPU and GPU frametimes.
 * @param rows All global performance rows.
 * @returns Performance rows, split by `frametime` and `frametime_gl`.
 */
function handleGlobals(rows: GlobalRow[], events: EventRow[], stacked: Partial<PerfLogRow>[]): GlobalResult {
  const frametime: GlobalResultRow[] = rows.filter(row => row.parent === "BuiltIn" && row.name === "FrameTime");
  const ft_max = Math.max(...frametime.map(grr => grr.total_time));

  const frametime_gl: GlobalResultRow[] = rows.filter(row => row.parent === "BuiltIn" && row.name === "FrameTimeGL");
  const ft_gl_max = Math.max(...frametime_gl.map(grr => grr.total_time));

  return {
    global: {frametime: frametime, frametime_gl: frametime_gl},
    events: events,
    stacked: stacked,
    max_val: Math.max(...[ft_max, ft_gl_max])
  };
}

/**
 * Transform csv line to event line.
 * @param row A complete line in the csv file.
 * @returns A line reduced to only include the frame and a label for the event.
 */
function handleEvent(row: Row): EventRow {
  return {
    frame: row.frame,
    label: [row.parent, row.name, row.comment].join(LABEL_DELIMITER)
  };
}

/**
 * Reduce all event lines to a set of events, identified by frame.
 * @param events One line per event.
 * @returns One line per frame.
 */
function handleEvents(events: EventRow[]): EventRow[] {
  const result: Map<number, string> = new Map();
  events.forEach(event => {
    if (!result.has(event.frame)) {
      result.set(event.frame, event.label);
    } else {
      result.set(event.frame, [result.get(event.frame), event.label].join(EVENT_DELIMITER));
    }
  });
  return Array.from(result, ([frame, label]) => ({frame: frame, label: label}) as EventRow);
}

function handleCall(row: Row): PerfLogRow | null {
  const blacklist = ["OnMouseMove"];
  const [source, target] = row.parent.split("->");
  const [_s, source_module, source_slot] = source.split("::");
  const [_t, target_module, target_slot] = target.split("::");
  if (blacklist.includes(row.name)) {
    return null;
  } else {
    return {
      frame: row.frame,
      type: row.type,
      parent: row.parent,
      source_module: source_module,
      source_slot: source_slot,
      target_module: target_module,
      target_slot: target_slot,
      name: row.name,
      comment: row.comment,
      frame_index: row.frame_index,
      api: row.api === "CPU" ? "CPU" : "OpenGL",
      start: row.start,
      total_time: row.total_time,
      self_time: row.self_time
    };
  }
}

function handleStack(row: Row): Partial<PerfLogRow> {
  return {
    frame: row.frame,
    parent: row.parent,
    api: row.api as CallApiType,
    name: row.name,
    type: row.type,
    total_time: row.total_time,
    self_time: row.self_time
  };
}

function handleStacks(rows: Partial<PerfLogRow>[]): Partial<PerfLogRow>[] {
  const cpu = rows.filter(row => row.type === "BuiltIn" && row.name === "FrameTime");
  const gpu = rows.filter(row => row.type === "BuiltIn" && row.name === "FrameTimeGL");
  const cpu_calls = rows.filter(row => row.type === "Call" && row.api === "CPU");
  const gpu_calls = rows.filter(row => row.type === "Call" && row.api === "OpenGL");

  const reducer = (acc, current): Partial<PerfLogRow> => {
    return {
      frame: current.frame,
      parent: current.parent,
      type: current.type,
      name: current.name,
      api: current.api,
      self_time: acc.self_time + current.self_time,
      total_time: acc.total_time + current.total_time
    };
  };
  const initialValue = {
    frame: 0,
    parent: "",
    name: "",
    api: "",
    type: "",
    self_time: 0,
    total_time: 0
  };

  // @ts-ignore TS2339
  const cpu_calls_grouped = Object.groupBy(cpu_calls, (d: Partial<PerfLogRow>) => d.frame);
  const cpu_calls_reduced = Object.values<PerfLogRow[]>(cpu_calls_grouped).map(d => d.reduce(reducer, initialValue));

  // @ts-ignore TS2339
  const gpu_calls_grouped = Object.groupBy(gpu_calls, (d: Partial<PerfLogRow>) => d.frame);
  const gpu_calls_reduced = Object.values<PerfLogRow[]>(gpu_calls_grouped).map(d => d.reduce(reducer, initialValue));

  console.log(
    `Global Log contains ${cpu.length} CPU, ${gpu.length} GPU, ${cpu_calls_reduced.length} CPU (reduced), and ${gpu_calls_reduced.length} GPU (reduced) entries.`
  );

  return [
    ...cpu,
    ...gpu,
    ...(cpu_calls_reduced as Partial<PerfLogRow>[]),
    ...(gpu_calls_reduced as Partial<PerfLogRow>[])
  ];
}

function mapValues(data: {header: string; index: number; value: string}): number | string {
  switch (data.header) {
    case "frame":
    case "global_index":
    case "frame_index":
      return parseInt(data.value);
    case "start":
    case "total_time":
    case "self_time":
      return parseFloat(data.value);
    default:
      return data.value;
  }
}

export function parse(path: string): Promise<Result> {
  return new Promise<Result>((resolve, reject) => {
    console.time("parse-csv");
    const global: GlobalRow[] = [];
    const events: EventRow[] = [];
    const perf: PerfLogRow[] = [];
    const stacked: Partial<PerfLogRow>[] = [];

    fs.createReadStream(path)
      .pipe(csv({quote: "'", separator: ";", mapValues: mapValues, strict: true}))
      .on("data", (data: Row) => {
        // Convert measurements to ms.
        // data.total_time /= 1000000;
        // data.self_time /= 1000000;

        switch (data.type) {
          case "Graph":
            events.push(handleEvent(data));
            break;
          case "MegaMol":
          case "BuiltIn":
            global.push(handleGlobal(data));
            stacked.push(handleStack(data));
            break;
          case "Call":
            const result = handleCall(data);
            if (result !== null) {
              perf.push(result);
              stacked.push(handleStack(data));
            }
            break;
        }
      })
      .on("end", () => {
        const eventsResult = handleEvents(events);
        const stackedResult = handleStacks(stacked);
        const globalResult = handleGlobals(global, eventsResult, stackedResult);
        console.timeEnd("parse-csv");
        resolve({
          global_log: globalResult,
          events: eventsResult,
          perf_log: perf
        });
      })
      .on("error", err => reject(err));
  });
}
