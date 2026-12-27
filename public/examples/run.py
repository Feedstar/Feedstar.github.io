"""Run the baseline MJCF models or downloaded Feedstar Live variations.

Usage: python run.py pendulum.xml
       python run.py pendulum.xml --damping 0.8 --angle 0.85
       python run.py actuator.xml --target 0.6 --gain 30 --kd 6
       python run.py contact.xml --friction 0.25
"""
import argparse
import json
import math
import time
from pathlib import Path
import mujoco

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("model", type=Path)
parser.add_argument("--damping", type=float)
parser.add_argument("--angle", type=float, help="radians")
parser.add_argument("--target", type=float, help="radians")
parser.add_argument("--gain", type=float)
parser.add_argument("--kd", type=float, help="actuator velocity feedback gain")
parser.add_argument("--no-gravity-comp", action="store_true", help="disable gravity compensation to observe PD steady-state error")
parser.add_argument("--friction", type=float)
parser.add_argument("--headless", action="store_true", help="report the final state without an OpenGL window")
parser.add_argument("--duration", type=float, default=3.2, help="seconds in headless mode")
args = parser.parse_args()
if not math.isfinite(args.duration) or args.duration <= 0:
    parser.error("Duration must be positive and finite.")
model = mujoco.MjModel.from_xml_path(str(args.model.resolve()))
data = mujoco.MjData(model)
mujoco.mj_resetDataKeyframe(model, data, 0)
# Preserve the selected Live condition unless the user supplies an override.
kind = args.model.stem.removesuffix("-a").removesuffix("-b")
if kind == "pendulum":
    if args.damping is not None:
        model.dof_damping[0] = args.damping
    if args.angle is not None:
        data.qpos[0] = args.angle
elif kind == "actuator":
    if args.target is not None:
        data.ctrl[0] = args.target
    if args.gain is not None:
        model.actuator_gainprm[0, 0] = args.gain
        model.actuator_biasprm[0, 1] = -args.gain
    if args.kd is not None:
        model.actuator_biasprm[0, 2] = -args.kd
    if args.no_gravity_comp:
        model.body_gravcomp[1:] = 0
elif kind == "contact" and args.friction is not None:
    model.geom_friction[:, 0] = args.friction
mujoco.mj_forward(model, data)
if args.headless:
    mujoco.mj_step(model, data, nstep=max(1, round(args.duration / model.opt.timestep)))
    mujoco.mj_forward(model, data)
    print(json.dumps({
        "time": data.time,
        "qpos": data.qpos.tolist(),
        "ctrl": data.ctrl.tolist(),
        "sensors": data.sensordata.tolist(),
    }))
    raise SystemExit

import mujoco.viewer

with mujoco.viewer.launch_passive(model, data) as viewer:
    while viewer.is_running():
        start = time.monotonic()
        mujoco.mj_step(model, data)
        viewer.sync()
        time.sleep(max(0, model.opt.timestep - (time.monotonic() - start)))
