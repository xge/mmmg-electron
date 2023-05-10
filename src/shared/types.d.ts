import Metadata from "@vivaxy/png/lib/helpers/metadata";

export type Image = {
  path: string;
  data: Metadata;
};

type Row = {
  frame: number;
  type: string;
  parent: string;
  name: string;
  comment: string;
  global_index: number;
  frame_index: number;
  api: string;
  start: number;
  total_time: number;
  self_time: number;
};

export type GlobalData = {frametime: GlobalResultRow[]; frametime_gl: GlobalResultRow[]};

export type GlobalRow = {
  frame: number;
  parent: string;
  name: string;
  total_time: number;
};
export type GlobalResultRow = {frame: number; total_time: number};
export type GlobalResult = {
  global: {frametime: GlobalResultRow[]; frametime_gl: GlobalResultRow[]};
  events: EventRow[];
  max_val: number;
};

export type EventRow = {
  frame: number;
  label: string;
};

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

export type Result = {
  global_log: GlobalResult;
  events: EventRow[];
  perf_log: Call[];
};

export type ModuleGraph = {
  event: EventRow;
  calls: Call[];
  modules: Module[];
  self_time_min: number;
  self_time_max: number;
  screenshot: number;
};

export type Module = {
  name: string;
  parameters: {[key: string]: Parameter | ParameterGroup};
  slots: Slot[];
  type: string;
  x: number;
  y: number;
  temp: number;
};

type Parameter = string;
type ParameterGroup = {
  [key: string]: string;
};
