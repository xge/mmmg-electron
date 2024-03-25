declare module "./assets/Legend.js";

export type Metric = "self_time" | "total_time";

export type CheckResult = {
  perf_log_st_check: boolean;
  perf_log_headers: boolean;
  screenshots_check: boolean;
};

export type Image = {
  path: string;
  graph_definition: string;
  b64: string;
  frame: number;
};

export type CallApiType = "CPU" | "OpenGL";

export type Row = {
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
  stacked: Partial<PerfLogRow>[];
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
  type: string;
  diff?: {
    total_time: number;
    self_time: number;
  };
  isin?: "FIRST" | "SECOND" | "BOTH";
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

type ParameterName = string;
type ParameterValue = string;
type ParameterGroup = {
  [key: ParameterName]: ParameterValue;
};
export type ModuleParameters = {[key: ParameterName]: ParameterValue | ParameterGroup};
export type Module = {
  name: string;
  parameters: ModuleParameters;
  slots: Slot[];
  type: string;
  x: number;
  y: number;
  isin?: "FIRST" | "SECOND" | "BOTH";
  diff?: ModuleParamDiff[];
};

export type Time = {
  api: CallApiType;
  name: string;
  total_time: number;
  self_time: number;
};

export type GraphDiff = {
  supergraph: ModuleGraph;
  ssim: number;
};

export type ModuleParamDiff = {
  name: string;
  oldValue: string | number;
  newValue: string | number;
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
  self_time: number[];
  total_time: number[];
};

export type Annotations = {
  tracks: Track[];
};

export type Track = {
  name: string;
  color: string;
  ranges: FrameRange[];
};

export type FrameRange = {
  start: number;
  end: number;
  label: string;
};
