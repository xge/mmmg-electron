import os
import time

import numpy as np
import pandas as pd
from PIL import Image
from loguru import logger
from sewar import full_ref

from Graph import Graph


class DataService:
    ssim_cache = {}
    img_cache = {}
    events = {}
    global_log = {}
    perf_log = {}
    global_log_json = {}
    threshold = 0.1

    def __init__(self, file_profiling_log: str, graph_dir: str):
        logger.info("Initializing DataService, loading image cache and profiling log.")

        # Fill image cache
        st = time.time()
        self.warmup_cache(graph_dir)
        et = time.time()
        logger.info(
            f"Done loading {len(self.img_cache)} images into cache in {(et - st):.2f}s."
        )

        # load profiling log
        st = time.time()
        self.read_csv(file_profiling_log)
        et = time.time()
        logger.info(
            f"Done parsing profiling log {file_profiling_log} in {(et - st):.2f}s."
        )
        self.threshold = self.perf_log.self_time.quantile(
            0.1
        )  # make user-defined in frontend

        frametime = self.global_log[
            (self.global_log.parent == "BuiltIn")
            & (self.global_log.name == "FrameTime")
        ]

        frametime_gl = self.global_log[
            (self.global_log.parent == "BuiltIn")
            & (self.global_log.name == "FrameTimeGL")
        ]

        self.global_log_json = {
            "global": {
                "frametime": frametime[["frame", "total_time"]].to_dict(orient="index"),
                "frametime_gl": frametime_gl[["frame", "total_time"]].to_dict(
                    orient="index"
                ),
            },
            "events": self.events.to_dict(orient="index"),
            "max_val": np.max(self.global_log.total_time),
        }

        logger.debug(
            f"Global log stats (total time): min {self.global_log.total_time.min():.4f}, mean {self.global_log.total_time.mean():.4f}, median {self.global_log.total_time.median():.4f}, max {self.global_log.total_time.max():.4f}."
        )
        logger.debug(
            f"Global log percentiles (total time): [.1: {self.global_log.total_time.quantile(0.1):.4f}, .95: {self.global_log.total_time.quantile(0.95):.4f}, .99: {self.global_log.total_time.quantile(0.99):.4f}]"
        )

        logger.debug(
            f"Perf log stats (self time): min {self.perf_log.self_time.min():.4f}, mean {self.perf_log.self_time.mean():.4f}, median {self.perf_log.self_time.median():.4f}, max {self.perf_log.self_time.max():.4f}."
        )
        logger.debug(
            f"Perf log percentiles (self time): [.1: {self.perf_log.self_time.quantile(0.1):.4f}, .95: {self.perf_log.self_time.quantile(0.95):.4f}, .99: {self.perf_log.self_time.quantile(0.99):.4f}]"
        )

        logger.debug(f"Log file contains {self.events.index.size} events.")
        logger.info("Done initializing DataService.")

    @staticmethod
    def find(frame, ev) -> int:
        f = ev[0]
        last = f
        for e in ev:
            if e == frame:
                f = e
                break
            if e > frame:
                f = last
                break
            if e < frame:
                last = e
        return f

    def find_screenshot_for_frame(self, frame: int) -> int:
        return self.find(frame, sorted(self.img_cache.keys()))

    def find_screenshot_for_event(self, event_frame: int) -> int:
        row = self.events[self.events.frame == event_frame]
        if "screenshot" in row:
            return int(row.screenshot.unique())
        else:
            ev = sorted(self.img_cache.keys())
            return self.find(event_frame, ev)

    def find_event(self, frame: int) -> int:
        ev = self.events.frame.unique()
        return self.find(frame, ev)

    def get_graph_from_frame(self, frame: int) -> Graph:
        img_data = self.img_cache[frame]
        graph_definition = img_data.info["MegaMol project"]
        graph = Graph(graph_definition)
        return graph

    def get_msssim(self, first: str, second: str) -> float:
        first = self.find_screenshot_for_frame(int(first))
        second = self.find_screenshot_for_frame(int(second))

        # We hit the diagonal
        if first == second:
            return 1.0

        # We hit below the diagonal: swap params
        if first > second:
            return self.get_msssim(second, first)

        # Check if we already computed
        cache_key = f"{first}x{second}"
        if cache_key in self.ssim_cache:
            return self.ssim_cache[cache_key]

        # Looks like we actually have to calculate ssim
        first_img = self.img_cache[first]
        second_img = self.img_cache[second]

        GT = np.asarray(first_img)
        P = np.asarray(second_img)

        result = full_ref.msssim(GT, P).real
        self.ssim_cache[cache_key] = result  # don't forget to update the cache
        return result

    def read_csv(self, filename: str):
        df = pd.read_csv(filename, sep=";", quotechar="'")
        df.total_time = df.total_time / 1000000  # convert to ms
        df.self_time = df.self_time / 1000000  # convert to ms

        events = df[df["type"] == "Graph"]
        events = events.fillna("")
        events["label"] = events[["parent", "name", "comment"]].agg(" ".join, axis=1)
        events = events[["frame", "label"]]
        events = events.groupby("frame", as_index=False).aggregate({"label": "|".join})
        self.events = events

        events["screenshot"] = [
            self.find_screenshot_for_event(frame) for frame in events.frame
        ]
        self.events = events

        global_log = df[df.type.isin(["MegaMol", "BuiltIn"])]
        global_log = global_log.drop(
            ["type", "comment", "frame_index", "api", "start", "self_time"], axis=1
        )
        self.global_log = global_log

        perf_log = df[df.type == "Call"].copy()
        perf_log[["source", "target"]] = perf_log.parent.str.split("->", expand=True)
        perf_log[
            ["_", "source_group", "source_module", "source_slot"]
        ] = perf_log.source.str.split("::", expand=True)
        perf_log[
            ["_", "target_group", "target_module", "target_slot"]
        ] = perf_log.target.str.split("::", expand=True)
        perf_log = perf_log.drop(columns=["source", "target", "_"])
        self.perf_log = perf_log

    def warmup_cache(self, dir: str):
        for img in os.listdir(dir):
            if img.endswith(".png"):
                event = int(img[:-4])
                image_data = Image.open(os.path.join(dir, f"{event}.png"))
                self.img_cache[event] = image_data.resize(
                    (640, 360), Image.Resampling.BILINEAR
                )
