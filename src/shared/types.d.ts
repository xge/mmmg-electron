import Metadata from "@vivaxy/png/lib/helpers/metadata";

export type Image = {
  path: string;
  graph_definition: string;
  data: Metadata;
  b64: string;
};

type CallApiType = "CPU" | "OpenGL";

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
  self_time_scaled: number;
};

export type GlobalData = {
  frametime: GlobalResultRow[];
  frametime_gl: GlobalResultRow[];
};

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

export type PerfLogRow = {
  frame: number;
  type: string;
  parent: string;
  source_module: string;
  source_slot: string;
  target_module: string;
  target_slot: string;
  name: string;
  comment: string;
  frame_index: number;
  api: CallApiType;
  start: number;
  total_time: number;
  self_time: number;
  self_time_scaled: number;
};

export type Result = {
  global_log: GlobalResult;
  events: EventRow[];
  perf_log: PerfLogRow[];
};

export type ModuleGraphCall = {
  parent: string;
  sourceModule: string;
  sourceSlot: string;
  targetModule: string;
  targetSlot: string;
  time: {[key: number]: Time};
  temp: number;
  type: string;
};

export type ModuleGraph = {
  event?: EventRow;
  calls: ModuleGraphCall[];
  modules: Module[];
  self_time_min: number;
  self_time_max: number;
};

export type Slot = {
  name: string;
  type: "OUT" | "IN";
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

export type Time = {
  api: CallApiType;
  name: string;
  total_time: number;
  self_time: number;
  self_time_scaled?: number;
};

export type GraphDiff = {
  first: ModuleGraph;
  second: ModuleGraph;
  diff: {
    modules: ModuleDiff[];
    calls: CallDiff[];
  };
  ssim: number;
};

type ModuleDiff = {
  name: string;
  deleted: boolean;
  parameterChanges: ModuleParamDiff[];
};

type ModuleParamDiff = {
  name: string;
  oldValue: string | number;
  newValue: string | number;
};

type CallDiff = {
  call: ModuleGraphCall;
  deleted: boolean;
  delta: number;
};

export type History = {
  parent: string;
  start: number;
  end: number;
  apis: CallApiType[];
  callbacks: string[];
  frames: HistoryFrame[];
};

export type HistoryFrame = {
  api: CallApiType;
  name: string;
  frame: number;
  frame_indices: number[];
  st_min: number;
  st_max: number;
  st_median: number;
};
