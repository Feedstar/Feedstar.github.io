"""Export a Feedstar MuJoCo Live keyframe and its sensor samples as CSV.

python measure.py spring-a.xml --seconds 3.2 --every 1 --out a.csv
Requires the mujoco Python package. No graphics context is needed.
"""

import argparse
import csv
import math
from pathlib import Path
import sys

import mujoco as mj


def header(model):
    columns = ["seconds"]
    for i in range(model.nsensor):
        name = model.sensor(i).name or f"sensor_{i}"
        count = model.sensor_dim[i]
        columns.extend([name] if count == 1 else [f"{name}_{j}" for j in range(count)])
    return columns


def export(model, stream, seconds, every):
    data = mj.MjData(model)
    mj.mj_resetDataKeyframe(model, data, model.key("start").id)
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(header(model))
    steps = round(seconds / model.opt.timestep)
    for i in range(steps + 1):
        if i:
            mj.mj_step(model, data)
        if i % every == 0 or i == steps:
            # Synchronize pose- and velocity-dependent sensors with the new state.
            mj.mj_forward(model, data)
            writer.writerow([f"{data.time:.9f}", *(f"{v:.12g}" for v in data.sensordata)])


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("model", type=Path, help="Downloaded standalone XML")
    p.add_argument("--seconds", type=float, default=3.2)
    p.add_argument("--every", type=int, default=1, help="Write every nth step")
    p.add_argument("--out", type=Path, help="New CSV file (default stdout)")
    args = p.parse_args()
    if args.every < 1 or args.seconds < 0 or not math.isfinite(args.seconds):
        p.error("use a nonnegative duration and a positive step interval")
    model = mj.MjModel.from_xml_path(str(args.model))
    if args.out is None:
        export(model, sys.stdout, args.seconds, args.every)
    else:
        with args.out.open("x", encoding="utf-8", newline="") as stream:
            export(model, stream, args.seconds, args.every)


if __name__ == "__main__":
    main()
