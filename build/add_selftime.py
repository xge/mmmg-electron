"""
Instructions:
    - install dependencies: pandas, scikit-learn, tqdm
    - change paths to input files, see `files` in `main()`
    - run (optional: set logging level)
"""
import argparse
import csv
import logging
import time

import pandas as pd
from sklearn.preprocessing import StandardScaler
from tqdm import tqdm
from tqdm.contrib.concurrent import process_map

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


def get_self_times_for_frame_rec(df: pd.DataFrame) -> pd.Series:
    stack_start = 0
    stack_end = len(df.index) - 1
    indices_values = process_stack(df, stack_start, stack_end)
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
    args = parser.parse_args()
    logging.basicConfig(level=args.loglevel)

    files = [
        "messung-sc\\sc2019_profiling_log.csv",
        "messung-splom\\splom_profiling_log.csv",
        "messung-parcos\\parcos_profiling_log.csv",
    ]
    for file in files:
        logging.info(f"Parsing {file}")
        df = pd.read_csv(file, sep=";", quotechar="'")
        df = df.drop(columns=["end (ns)"])
        df = df.rename(columns={"start (ns)": "start", "duration (ns)": "total_time"})
        df["self_time"] = 0.0
        calls = df[df.type == "Call"].copy()

        logging.debug("Splitting parents")
        calls[["source", "target"]] = calls.parent.str.split("->", expand=True)
        calls[["_", "source_module", "source_slot"]] = calls.source.str.split(
            "::", expand=True
        )
        calls[["_", "target_module", "target_slot"]] = calls.target.str.split(
            "::", expand=True
        )
        calls = calls.drop(columns=["source", "target", "_"])

        logging.debug("Calculating self times")
        st = time.time()

        logging.debug("Creating task list.")
        for api in ["CPU", "OpenGL"]:
            dataframe = calls[calls.api == api]
            tasks = []
            included_frames = dataframe.frame.unique()
            start = max(0, min(included_frames))
            end = max(included_frames) - 1
            for f in tqdm(range(start, end), desc=f"Parsing tasks for {api}"):
                tasks.append(dataframe[dataframe.frame == f])
            self_time_values = process_map(
                get_self_times_for_frame_rec,
                tasks,
                max_workers=14,
                chunksize=25,
                desc=f"Executing tasks for {api}",
            )
            self_times = pd.concat(self_time_values)
            self_times = self_times.sort_index()
            df.loc[self_times.index, "self_time"] = self_times

            # Include scaling in pre-processing, as it's horrible to do in js.
            self_times_scaled = [
                pd.Series(
                    StandardScaler().fit_transform(x.values.reshape(-1, 1)).reshape(-1),
                    index=x.index,
                )
                for x in self_time_values
            ]
            self_times_scaled = pd.concat(self_times_scaled)
            self_times_scaled = self_times_scaled.sort_index()
            df.loc[self_times_scaled.index, "self_time_scaled"] = self_times_scaled

            total_times_scaled = [
                pd.Series(
                    StandardScaler()
                    .fit_transform(x.total_time.values.reshape(-1, 1))
                    .reshape(-1),
                    index=x.index,
                )
                for x in tasks
            ]
            total_times_scaled = pd.concat(total_times_scaled)
            total_times_scaled = total_times_scaled.sort_index()
            df.loc[total_times_scaled.index, "total_time_scaled"] = total_times_scaled

        et = time.time()
        logging.info(f"Finished calculations of self time in {(et - st):.2f}s.")

        logging.debug(f"Starting csv export for {df.index.size} lines.")
        OUT_CSV = file.replace(".csv", "_st.csv")
        st = time.time()
        df.to_csv(
            OUT_CSV, sep=";", quotechar="'", index=False, quoting=csv.QUOTE_NONNUMERIC
        )
        et = time.time()
        logging.info(f"Csv export {OUT_CSV} finished in {(et - st):.2f}s.")

        if (
            EXCEL_EXPORT == True and df.index.size < 1048576
        ):  # magic number: max lines in an excel sheet
            logging.debug(f"Starting Excel export for {df.index.size} lines.")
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
            logging.info(f"Excel export {OUT_XLS} finished in {(et - st):.2f}s.")

        logging.info("Terminating.")
