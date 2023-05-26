import workerpool from "workerpool";
import * as fs from "node:fs";
import type {Row, GlobalRow, EventRow, Result, GlobalResult, GlobalResultRow, PerfLogRow} from "~shared/types";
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
function handleGlobals(rows: GlobalRow[], events: EventRow[]): GlobalResult {
  const frametime: GlobalResultRow[] = rows.filter(row => row.parent === "BuiltIn" && row.name === "FrameTime");
  const ft_max = Math.max(...frametime.map(grr => grr.total_time));

  const frametime_gl: GlobalResultRow[] = rows.filter(row => row.parent === "BuiltIn" && row.name === "FrameTimeGL");
  const ft_gl_max = Math.max(...frametime_gl.map(grr => grr.total_time));

  return {
    global: {frametime: frametime, frametime_gl: frametime_gl},
    events: events,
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
  return Array.from(result, ([frame, label]) => ({frame: frame, label: label} as EventRow));
}

function handleCall(row: Row): PerfLogRow {
  const [source, target] = row.parent.split("->");
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const [_s, source_module, source_slot] = source.split("::");
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const [_t, target_module, target_slot] = target.split("::");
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
    total_time_scaled: row.total_time_scaled,
    self_time: row.self_time,
    self_time_scaled: row.self_time_scaled
  };
}

function mapValues(data: {header: string; index: number; value: string}) {
  const {header, index, value} = data;
  switch (header) {
    case "frame":
    case "global_index":
    case "frame_index":
      return parseInt(value);
    case "start":
    case "total_time":
    case "total_time_scaled":
    case "self_time":
    case "self_time_scaled":
      return parseFloat(value);
    default:
      return value;
  }
}

export function parse(path: string): Promise<Result> {
  return new Promise<Result>((resolve, reject) => {
    console.time("parse-csv");
    const global: GlobalRow[] = [];
    const events: EventRow[] = [];
    const perf: PerfLogRow[] = [];

    fs.createReadStream(path)
      .pipe(csv({quote: "'", separator: ";", mapValues: mapValues, strict: true}))
      .on("data", (data: Row) => {
        // Convert measurements to ms.
        data.total_time /= 1000000;
        data.self_time /= 1000000;

        switch (data.type) {
          case "Graph":
            events.push(handleEvent(data));
            break;
          case "MegaMol":
          case "BuiltIn":
            global.push(handleGlobal(data));
            break;
          case "Call":
            perf.push(handleCall(data));
            break;
        }
      })
      .on("end", () => {
        console.timeEnd("parse-csv");
        const eventsResult = handleEvents(events);
        const globalResult = handleGlobals(global, eventsResult);
        resolve({
          global_log: globalResult,
          events: eventsResult,
          perf_log: perf
        });
      })
      .on("error", err => reject(err));
  });
}

const api: LogParser = {
  parse: parse
};

workerpool.worker(api);
