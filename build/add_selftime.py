import argparse
import csv
import logging
import time

import pandas as pd
from tqdm import tqdm
from tqdm.contrib.concurrent import process_map

LOG = logging.getLogger(__name__)
EXCEL_EXPORT = False


def process_stack(
    dataframe: pd.DataFrame, stack_start: int, stack_end: int
) -> list[tuple[int, float]]:
    result = []
    row = dataframe.iloc[stack_start]
    dur = row.total_time
    dest_mod = row.target_module
    valid_end = stack_end

    for row_it in range(stack_start + 1, stack_end + 1):
        r2 = dataframe.iloc[row_it]
        d2 = r2.total_time
        sm = r2.source_module
        dm = r2.target_module
        if dm == dest_mod:
            valid_end = row_it - 1
            break
        if sm == dest_mod:
            dur = dur - d2

    assert dur >= 0

    if stack_start + 1 <= valid_end:
        result += process_stack(dataframe, stack_start + 1, valid_end)

    # process rest at same level
    if valid_end + 1 <= stack_end:
        result += process_stack(dataframe, valid_end + 1, stack_end)

    result.append((row.name, dur))
    return result


def process_frame(dataframe, stack_start, stack_end) -> list[tuple[int, float]]:
    result = []

    tasks = []
    for row_it in range(stack_start, stack_end + 1):
        tasks.append(row_it)

    while len(tasks) > 0:
        task = tasks.pop(0)
        row = dataframe.iloc[task]
        dur = row["total_time"]
        parent = row["parent"]
        callback = row["name"]
        dest_mod = row["target_module"]

        for row_it in range(task + 1, stack_end + 1):
            r2 = dataframe.iloc[row_it]
            f2 = r2["frame"]
            p2 = r2["parent"]
            c2 = r2["name"]
            d2 = r2["total_time"]
            sm = r2["source_module"]
            dm = r2["target_module"]
            if dm == dest_mod:
                # we got called again ourselves, stack was closed
                break
            if sm == dest_mod:
                if r2["start"] >= row["start"] and r2["end"] <= row["end"]:
                    # we called stuff
                    dur = dur - d2
                else:
                    LOG.error(f"Stray call to {p2} : {c2} from nowhere detected in Frame {f2}.")

        if dur < 0:
            LOG.error(
                f"Duration should be positive, but is {dur} for {parent} in frame {row['frame']} and api {row['api']}."
            )

        result.append((row.name, dur))
    return result


def get_self_times_for_frame(df: pd.DataFrame, mode: str = "FRAME") -> pd.Series:
    fn = process_stack
    if mode == "FRAME":
        fn = process_frame

    stack_start = 0
    stack_end = len(df.index) - 1
    indices_values = fn(df, stack_start, stack_end)
    indices = list(map(lambda x: x[0], indices_values))
    values = list(map(lambda x: x[1], indices_values))
    return pd.Series(data=values, index=indices)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "-d",
        "--debug",
        help="Print lots of debugging statements",
        action="store_const",
        dest="loglevel",
        const=logging.DEBUG,
        default=logging.WARNING,
    )
    parser.add_argument(
        "-v",
        "--verbose",
        help="Be verbose",
        action="store_const",
        dest="loglevel",
        const=logging.INFO,
    )
    parser.add_argument("files", nargs="+", help="logs to process")
    args = parser.parse_args()
    logging.basicConfig(level=args.loglevel)

    for file in args.files:
        LOG.info(f"Parsing {file}")
        df = pd.read_csv(file, sep=";", quotechar="'")
        df = df.rename(columns={"end (ns)": "end", "start (ns)": "start", "duration (ns)": "total_time"})
        df["self_time"] = 0.0
        calls = df[df.type == "Call"].copy()

        LOG.debug("Splitting parents")
        calls[["source", "target"]] = calls.parent.str.split("->", expand=True)
        calls[["_", "source_module", "source_slot"]] = calls.source.str.split(
            "::", expand=True
        )
        calls[["_", "target_module", "target_slot"]] = calls.target.str.split(
            "::", expand=True
        )
        calls = calls.drop(columns=["source", "target", "_"])

        LOG.debug("Calculating self times")
        st = time.time()

        LOG.debug("Creating task list.")
        for api in calls.api.unique():
            dataframe = calls[calls.api == api]
            tasks = []
            included_frames = dataframe.frame.unique()
            start = max(0, min(included_frames))
            end = max(included_frames) - 1
            for f in tqdm(range(start, end), desc=f"Parsing tasks for {api}"):
                tasks.append(dataframe[dataframe.frame == f])
            self_time_values = process_map(
                get_self_times_for_frame,
                tasks,
                max_workers=14,
                chunksize=25,
                desc=f"Executing tasks for {api}",
            )
            self_times = pd.concat(self_time_values)
            self_times = self_times.sort_index()
            df.loc[self_times.index, "self_time"] = self_times

        df = df.drop(columns=["end"])

        et = time.time()
        LOG.info(f"Finished calculations of self time in {(et - st):.2f}s.")

        LOG.debug(f"Starting csv export for {df.index.size} lines.")
        OUT_CSV = file.replace(".csv", "_st.csv")
        st = time.time()
        df.to_csv(
            OUT_CSV, sep=";", quotechar="'", index=False, quoting=csv.QUOTE_NONNUMERIC
        )
        et = time.time()
        LOG.info(f"csv export {OUT_CSV} finished in {(et - st):.2f}s.")

        if (
            EXCEL_EXPORT == True and df.index.size < 1048576
        ):  # magic number: max lines in an excel sheet
            LOG.debug(f"Starting Excel export for {df.index.size} lines.")
            OUT_XLS = file.replace(".csv", "_st.xlsx")
            st = time.time()
            df.to_excel(
                OUT_XLS,
                engine="openpyxl",
                index=False,
                columns=[
                    "frame",
                    "type",
                    "parent",
                    "name",
                    "api",
                    "total_time",
                    "total_time_scaled",
                    "self_time",
                    "self_time_scaled",
                ],
            )
            et = time.time()
            LOG.info(f"Excel export {OUT_XLS} finished in {(et - st):.2f}s.")

        LOG.info("Terminating.")
