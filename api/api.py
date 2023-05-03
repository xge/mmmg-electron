import os

import uvicorn
import pandas as pd
from deepdiff import DeepDiff
from deepdiff.helper import CannotCompare
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from dotenv import load_dotenv
from loguru import logger

from DataService import DataService
from logger import init_logging

load_dotenv(".env")

FILE_PROFILING_LOG = os.environ.get("FILE_PROFILING_LOG")
DIR_GRAPHS = os.environ.get("DIR_GRAPHS")
HISTORY_SIZE = int(
    os.environ.get("HISTORY_SIZE")
)  # number of previous frames to include in call["times"]

app = FastAPI(title="MMModuleGraph Backend")
app.mount("/screenshot", StaticFiles(directory=DIR_GRAPHS), name="screenshot")

init_logging()

origins = [
    "http://localhost",
    "https://localhost",
    "http://localhost:4242",
    "http://localhost:5173",
    "http://127.0.0.1",
    "https://127.0.0.1",
    "http://127.0.0.1:4242",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:80",
    "http://127.0.0.1:8080",
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

ds = DataService(FILE_PROFILING_LOG, DIR_GRAPHS)


@app.get("/global")
def global_log():
    return ds.global_log_json


@app.get("/frame/{frame}")
def frame_json(
    frame: str,
    history_size: int = HISTORY_SIZE,
    threshold: float = ds.threshold,
    reference: str = "max",
):
    frame = int(frame)
    event = ds.find_event(frame)
    screenshot = ds.find_screenshot_for_frame(frame)
    g = ds.get_graph_from_frame(screenshot)
    g.annotate(ds.perf_log, frame, history_size, threshold, reference)
    result = g.serialize()
    result["event"] = ds.events[ds.events.frame == event].to_dict(orient="index")
    result["screenshot"] = screenshot
    return result


def compare_func_mod(x, y, level=None):
    try:
        return x["name"] == y["name"]
    except Exception:
        raise CannotCompare() from None


def compare_func_call(x, y, level=None):
    try:
        return x["parent"] == y["parent"]
    except Exception:
        raise CannotCompare() from None


@app.get("/diff/{first}/{second}")
def frame_diff(first: str, second: str):
    first_graph = ds.get_graph_from_frame(
        ds.find_screenshot_for_event(ds.find_event(int(first)))
    )
    first_dict = first_graph.serialize()

    second_graph = ds.get_graph_from_frame(
        ds.find_screenshot_for_event(ds.find_event(int(second)))
    )
    second_dict = second_graph.serialize()

    diff_result_modules = DeepDiff(
        first_dict["modules"],
        second_dict["modules"],
        iterable_compare_func=compare_func_mod,
    )
    diff_mods_dict = diff_result_modules.to_dict()
    logger.debug(diff_result_modules)

    diff_result_calls = DeepDiff(
        first_dict["calls"],
        second_dict["calls"],
        iterable_compare_func=compare_func_call,
    )
    diff_calls_dict = diff_result_calls.to_dict()
    logger.debug(diff_result_calls)

    mssim_result = ds.get_msssim(first, second)

    return {
        "diff": {
            "modules": diff_mods_dict,
            "calls": diff_calls_dict,
        },
        "ssim": mssim_result,
    }


@app.get("/ssim/{first}/{second}")
def ssim(first: str, second: str):
    ssim_result = ds.get_msssim(first, second)
    return ssim_result


@app.get("/history/{parent}")
def history(parent: str, frame: int = 1, history_size: int = 30):
    start = max(frame - history_size, 0)
    end = min(frame + history_size, ds.perf_log.frame.max())
    result = ds.perf_log[
        (ds.perf_log.parent == parent)
        & (ds.perf_log.frame > start)
        & (ds.perf_log.frame <= end)
    ]
    rows = (
        result.groupby(["api", "name", "frame"])
        .agg(
            st_min=pd.NamedAgg(column="self_time", aggfunc="min"),
            st_max=pd.NamedAgg(column="self_time", aggfunc="max"),
            st_mean=pd.NamedAgg(column="self_time", aggfunc="mean"),
            st_median=pd.NamedAgg(column="self_time", aggfunc="median"),
            st_count=pd.NamedAgg(column="frame_index", aggfunc="count"),
        )
        .reset_index()
    )
    return {
        "parent": parent,
        "start": start,
        "end": end,
        "apis": result.api.unique().tolist(),
        "callbacks": result.name.unique().tolist(),
        "self_time": result.self_time.describe().to_dict(),
        "total_time": result.total_time.describe().to_dict(),
        "frames": rows.to_dict(orient="index"),
    }


@app.get("/screenshot-number/{frame}")
def screenshot_number(frame: int) -> int:
    return ds.find_screenshot_for_frame(frame)


if __name__ == "__main__":
    uvicorn.run("api:app", host="localhost", port=8000, workers=1, env_file=".env")
