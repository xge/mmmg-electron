type CallApiType = "CPU" | "OpenGL";

export type GlobalREST = {
  events: Events;
  global: GlobalPerformances;
  max_val: number;
};

export type GlobalPerformances = {
  frametime: Performances;
  frametime_gl: Performances;
};

export type Performances = {
  [key: string]: Performance;
};

type Performance = {
  frame: number;
  total_time: number;
};

export type Events = {
  [key: string]: Event;
};

export type Event = {
  frame: number;
  label: string;
  screenshot: number;
};

export type Call = {
  parent: string;
  sourceModule: string;
  sourceSlot: string;
  targetModule: string;
  targetSlot: string;
  time: {[key: number]: Time};
  temp: number;
  type: string;
};

export type Time = {
  api: CallApiType;
  name: string;
  total_time: number;
  self_time: number;
  self_time_scaled: number;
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

export type Slot = {
  name: string;
  type: "OUT" | "IN";
};

export type ModuleGraph = {
  event: Events;
  calls: Call[];
  modules: Module[];
  self_time_min: number;
  self_time_max: number;
  screenshot: number;
};

export type GraphDiff = {
  diff: Diff;
  ssim: number;
};

export type Diff = {
  modules: Modules;
  calls: Calls;
};

enum DeepDiffKey {
  TYPE_CHANGES = "type_changes",
  DICT_ITEM_ADD = "dictionary_item_added",
  DICT_ITEM_REM = "dictionary_item_removed",
  VAL_CHANGED = "values_changed",
  UNPROC = "unprocessed",
  IT_ITEM_ADD = "iterable_item_added",
  IT_ITEM_REM = "iterable_item_removed",
  IT_ITEM_MOV = "iterable_item_moved",
  ATTR_ADD = "attribute_added",
  ATTR_REM = "attribute_removed",
  SET_ITEM_REM = "set_item_removed",
  SET_ITEM_ADD = "set_item_added",
  REP = "repitition_change"
}

export type Modules = {
  [key in DeepDiffKey]?: {[key: string]: Partial<Module>};
};
export type Calls = {
  [key in DeepDiffKey]?: {[key: string]: Partial<Call>};
};

export type History = {
  parent: string;
  start: number;
  end: number;
  apis: CallApiType[];
  callbacks: string[];
  self_time: PandasStats;
  total_time: PandasStats;
  frames: {
    [key: string]: HistoryFrame;
  };
};

export type HistoryFrame = {
  api: CallApiType;
  name: string;
  frame: number;
  st_min: number;
  st_max: number;
  st_mean: number;
  st_median: number;
  st_count: number;
};

type PandasStats = {
  count: number;
  mean: number;
  std: number;
  min: number;
  "25%": number;
  "50%": number;
  "75%": number;
  max: number;
};
