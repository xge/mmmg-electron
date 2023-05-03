import json
from typing import List, TypedDict, Literal, Dict

import pandas as pd
from sklearn.preprocessing import StandardScaler


class View(TypedDict):
    name: str
    moduleName: str


class Slot(TypedDict):
    name: str
    type: Literal["IN", "OUT"]


class Module(TypedDict):
    name: str
    type: str
    x: int
    y: int
    slots: List[Slot]
    parameters: Dict
    temp: int


class History(TypedDict):
    frame: int
    time: float


class TimeEntry(TypedDict):
    api: str
    name: str
    time: float
    history: List[History]


class Call(TypedDict):
    type: str
    sourceModule: str
    sourceSlot: str
    targetModule: str
    targetSlot: str
    parent: str
    time: TimeEntry
    temp: float


class ParseResult(TypedDict):
    modules: List[Module]
    calls: List[Call]
    version: str
    view: View


class SerializedGraph(TypedDict):
    modules: List[Module]
    calls: List[Call]
    self_time_min: float
    self_time_max: float


def parse(definition: str) -> ParseResult:
    modules: List[Module] = []
    calls: List[Call] = []
    version: str = "HEAD"
    view: View = {"name": "initial", "moduleName": "initial"}

    for line in definition.splitlines():
        if line == "":
            continue

        try:
            call_name: str = line[0 : line.index("(")]
            params: str = line[line.find("(") + 1 : line.find(")")]
        except ValueError:
            # happens on multi-line strings in the lua file.
            # FIXME: what if theres an opening parenthesis in the line?
            continue

        match call_name:
            case "mmCheckVersion":
                version = params[1:-1]
            case "mmCreateView":
                entries = params.split(",")
                name = entries[0][1:-1]
                m_type = entries[1][1:-1]
                m_name = entries[2][1:-1].split("::")[1]
                view = {"name": name, "moduleName": m_name}
                module: Module = {
                    "name": m_name,
                    "type": m_type,
                    "x": 0,
                    "y": 0,
                    "slots": [],
                    "parameters": {},
                }
                modules.append(module)
            case "mmCreateModule":
                entries = params.split(",")
                m_type = entries[0][1:-1]
                m_name = entries[1][1:-1][2:]
                module: Module = {
                    "name": m_name,
                    "type": m_type,
                    "x": 0,
                    "y": 0,
                    "slots": [],
                    "calls": [],
                    "parameters": {},
                }
                modules.append(module)
            case "mmCreateCall":
                entries = params.split(",")
                c_type = entries[0][1:-1]
                source = entries[1][1:-1].split("::")
                source_module = list(filter(lambda m: m["name"] == source[1], modules))[
                    0
                ]
                source_slot = source[2]
                target = entries[2][1:-1].split("::")
                target_module = list(filter(lambda m: m["name"] == target[1], modules))[
                    0
                ]
                target_slot = target[2]

                call: Call = {
                    "type": c_type,
                    "sourceModule": source_module["name"],
                    "sourceSlot": source_slot,
                    "targetModule": target_module["name"],
                    "targetSlot": target_slot,
                    "parent": f"::::{source_module['name']}::{source_slot}->::::{target_module['name']}::{target_slot}",
                }
                calls.append(call)

                source_slots = list(map(lambda m: m["name"], source_module["slots"]))
                if source_slot not in source_slots:
                    source_module["slots"].append({"name": source_slot, "type": "OUT"})

                target_slots = list(map(lambda m: m["name"], target_module["slots"]))
                if target_slot not in target_slots:
                    target_module["slots"].append({"name": target_slot, "type": "IN"})

            case "mmSetParamValue":
                if len(params) == 0:
                    continue

                # entries is something like "::foo::bar",[=[value]=]
                entries = params.split("[=[")
                parameter_entries = entries[0][:-1]  # remove the trailing ,
                parameter_entries = parameter_entries[1:-1]  # remove the quotes
                parameter_entries = parameter_entries.split(
                    "::"
                )  # ["", foo, bar], because module starts with ::
                parameter_entries.pop(0)  # remove first null value
                value = entries[1][:-3]  # value

                if len(parameter_entries) == 2:
                    module_name = parameter_entries[0]
                    parameter_name = parameter_entries[1]
                    module_list = list(
                        filter(lambda m: m["name"] == module_name, modules)
                    )
                    module = module_list[0]
                    module["parameters"][parameter_name] = value
                elif len(parameter_entries) == 3:
                    module_name = parameter_entries[0]
                    group_name = parameter_entries[1]
                    parameter_name = parameter_entries[2]
                    module_list = list(
                        filter(lambda m: m["name"] == module_name, modules)
                    )
                    module = module_list[0]
                    if group_name not in module["parameters"]:
                        module["parameters"][group_name] = {parameter_name: value}
                    else:
                        module["parameters"][group_name][parameter_name] = value

            case "mmSetGUIState":
                value = params[3:-3]
                obj = json.loads(value)

                for name in obj["GraphStates"]["Project"]["Modules"]:
                    pos = obj["GraphStates"]["Project"]["Modules"][name][
                        "graph_position"
                    ]
                    begin_module_name = name.rindex("::") + 2
                    m = list(
                        filter(lambda m: m["name"] == name[begin_module_name:], modules)
                    )[0]
                    m["x"] = pos[0]
                    m["y"] = pos[1]

    return {"modules": modules, "calls": calls, "version": version, "view": view}


class Graph(object):
    version: str
    view: View
    modules: List[Module]
    calls: List[Call]
    min_val: float
    max_val: float

    def __init__(self, definition: str):
        result = parse(definition)
        self.version = result["version"]
        self.view = result["view"]
        self.modules = result["modules"]
        self.calls = result["calls"]
        self.min_val = 0.0
        self.max_val = 0.0

    def serialize(self) -> SerializedGraph:
        return {
            "modules": self.modules,
            "calls": self.calls,
            "self_time_min": self.min_val,
            "self_time_max": self.max_val,
        }

    def annotate(
        self,
        perf_log: pd.DataFrame,
        frame: int,
        history_size: int,
        threshold: float,
        reference: str,
    ) -> None:
        start = max(0, frame - history_size)
        end = frame
        perf_log["self_time_scaled"] = -1.0
        performance_data = perf_log[
            (perf_log.frame >= start)
            & (perf_log.frame <= end)
            & (perf_log.self_time > threshold)
        ]  # scoped to frame range and threshold

        # add scaled self times to current frame
        scaled = StandardScaler().fit_transform(
            performance_data[performance_data.frame == frame].self_time.values.reshape(
                -1, 1
            )
        )
        performance_data.loc[
            performance_data[performance_data.frame == frame].index, "self_time_scaled"
        ] = scaled

        for module in self.modules:
            module_data = performance_data[
                (performance_data.target_module == module["name"])
                | (performance_data.source_module == module["name"])
            ]
            module_data = module_data[module_data.frame < frame]
            module_data = module_data.groupby("frame", as_index=False).aggregate(
                {"self_time": "sum"}
            )
            temp = int(len(module_data.index))
            module["temp"] = temp

        # to prevent nans, coerce to 0.0 in case `performance_data` is empty
        self.min_val = max(
            0.0, performance_data[performance_data.frame == frame].self_time.min()
        )
        self.max_val = max(
            0.0, performance_data[performance_data.frame == frame].self_time.max()
        )

        for call in self.calls:
            perf_current = performance_data[
                (performance_data.frame == frame)
                & (performance_data.parent == call["parent"])
            ]  # scoped to current call and EXACTLY ONE frame
            time = (
                perf_current[
                    ["api", "name", "total_time", "self_time", "self_time_scaled"]
                ]
                .sort_values("self_time", ascending=False)
                .head(1)
            )
            call["time"] = time.to_dict(orient="index")

            if time.index.size > 0:
                call["temp"] = time.self_time_scaled.values[0]
            else:
                call["temp"] = 0.0
