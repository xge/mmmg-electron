import * as fs from "node:fs";
const csv = require("csv-parser");

type Row = {
  frame: number;
  type: string;
  parent: string;
  name: string;
  comment: string;
  global_index: number;
  framge_index: number;
  api: string;
  start: number;
  total_time: number;
  self_time: number;
};

export type GlobalRow = {
  frame: number;
  parent: string;
  name: string;
  total_time: number;
};

export type EventRow = {
  frame: number;
  label: string;
};

export type Result = {
  global_log: GlobalResult;
  events: EventRow[];
  perf_log: Call[];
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

export type GlobalResultRow = {frame: number; total_time: number};
export type GlobalResult = {
  global: {frametime: GlobalResultRow[]; frametime_gl: GlobalResultRow[]};
  events: EventRow[];
  max_val: number;
};

/**
 * Split global performance log into CPU and GPU frametimes.
 * @param rows All global performance rows.
 * @returns Performance rows, split by `frametime` and `frametime_gl`.
 */
function handleGlobals(rows: GlobalRow[], events: EventRow[]): GlobalResult {
  const frametime: GlobalResultRow[] = rows.filter(row => row.parent === "BuiltIn" && row.name === "FrameTime");
  const frametime_gl: GlobalResultRow[] = rows.filter(row => row.parent === "BuiltIn" && row.name === "FrameTimeGL");

  return {
    global: {frametime: frametime, frametime_gl: frametime_gl},
    events: events,
    max_val: Math.max(...rows.map(row => row.total_time))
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
    label: `${row.parent} ${row.name} ${row.comment}`
  };
}

/**
 * Reduce all event lines to a set of events, identified by frame.
 * TODO: add screenshot to each event.
 * @param events One line per event.
 * @returns One line per frame.
 */
function handleEvents(events: EventRow[]): EventRow[] {
  const result: EventRow[] = [];
  events.forEach(event => {
    if (result[event.frame] === undefined) {
      result[event.frame] = event;
    } else {
      result[event.frame].label += `| ${event.label}`;
    }
  });
  return result;
}

export type Call = {
  frame: number;
  type: string;
  parent: string;
  source_group: string;
  source_module: string;
  source_slot: string;
  target_group: string;
  target_module: string;
  target_slot: string;
  name: string;
  comment: string;
  frame_index: number;
  api: string;
  start: number;
  total_time: number;
  self_time: number;
};
function handleCall(row: Row): Call {
  const [source, target] = row.parent.split("->");
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const [_s, source_group, source_module, source_slot] = source.split("::");
  /* eslint-disable @typescript-eslint/no-unused-vars */
  const [_t, target_group, target_module, target_slot] = target.split("::");
  return {
    frame: row.frame,
    type: row.type,
    parent: row.parent,
    source_group: source_group,
    source_module: source_module,
    source_slot: source_slot,
    target_group: target_group,
    target_module: target_module,
    target_slot: target_slot,
    name: row.name,
    comment: row.comment,
    frame_index: row.framge_index,
    api: row.api,
    start: row.start,
    total_time: row.total_time,
    self_time: row.self_time
  };
}

export function parse(path: string) {
  return new Promise<Result>((resolve, reject) => {
    console.time("parse-csv");

    const global: GlobalRow[] = [];
    const events: EventRow[] = [];
    const perf: Call[] = [];

    fs.createReadStream(path)
      .pipe(csv({quote: "'", separator: ";"}))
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
        const globalResult = handleGlobals(global, events);
        resolve({global_log: globalResult, events: eventsResult, perf_log: perf});
      })
      .on("error", err => reject(err));
  });
}
