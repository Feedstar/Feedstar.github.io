---
title: 目标、误差，以及抵达的过程。
description: 从相同的目标角度出发，分开观察 P、D 与重力补偿对连杆运动的影响。
category: 控制入门
number: '002'
example: actuator
---

给连杆一个目标角度，它会怎样抵达？这个例子把位置纠偏与速度制动分开，让 PD 控制的两部分都能够被观察。

[打开实验 02 · 单关节 PD](/lab/actuator/)。连杆在竖直平面内绕固定底座转动。MuJoCo Live 里的金色标记指向目标角度 0.6 rad，比较两组连杆第一次越过标记的幅度。

## P 负责接近，D 帮助收住

目标是一个固定角度，因此目标角速度为 0。单位传动关系下，执行器在限幅前请求的力矩为：

```text
e = q_target − q
τ_P = Kp · e
τ_D = −Kd · q̇
τ_PD = τ_P + τ_D
```

P 项根据位置误差推动连杆；误差为零时，P 项也为零。D 项根据角速度施加相反方向的力矩，帮助连杆减速，减少越过目标后的往返摆动。

模型将执行器输出限制在 ±40 N·m 内。重力补偿另行施加，不计入执行器的 PD 输出。

## 在 MuJoCo 中明确写出 PD

`position` 执行器的 `kp` 表示位置反馈增益，`kv` 表示速度反馈增益。下文把后者记为 **Kd**。

```xml
<body name="arm" pos="0 0 .3" gravcomp="1">
  <joint name="hinge" type="hinge" axis="0 1 0"
         damping="0" limited="true" range="-100 100"/>
  <!-- 连杆几何体见完整模型 -->
</body>

<actuator>
  <position name="servo" joint="hinge" kp="30" kv="6"
            ctrlrange="-1.4 1.4" forcerange="-40 40"/>
</actuator>
```

关节被动阻尼设为 0，减速作用来自 D 项。两组模型都使用 `implicitfast` 积分器和相同的 Kp，只有 `kv` 的值不同。

## 为什么默认补偿重力

连杆受到重力作用。没有补偿时，在一个倾斜的静止姿态上，需要维持力矩来平衡重力。静止时 D 项为零，P 项通常只能通过保留一部分位置误差提供这个力矩。

所以，把 Kp 提高到上限也不意味着误差严格为零；提高 Kd 主要改变动态响应，也不能单独消除这个静态偏差。

两组实验都用 `gravcomp="1"` 补偿连杆自重。要观察静态偏差，可以在本地运行时关闭补偿。

## 按同一个起点比较

1. 在「Kd = 1」下启动 Live。留意连杆第一次越过目标后，反向运动的幅度。
2. 切换到「Kd = 6」。两次的目标都为 0.6 rad，Kp 都是 30。比较回摆幅度和等待时间。
3. 用 **Pause** 暂停，在 **Keyframe** 选择 `start`。降低 **Speed** 后再按 **Run**，观察连杆接近目标的过程。
4. 用本地脚本关闭重力补偿，等待稳定，记录剩余角度误差。
5. 将脚本参数改为 `--gain 100`，比较相同重力条件下的最终姿态。

过大的速度反馈会让响应迟缓，过小则可能反复超调。比较时应同时关心第一次越过目标的幅度和最终稳定的时间。

下载[基础模型](/examples/actuator.xml)和[本地脚本](/examples/run.py)。运行 `python run.py actuator.xml --gain 30 --kd 6 --no-gravity-comp`，再去掉最后一个选项，比较重力补偿的影响。

参考：[MuJoCo 位置执行器](https://mujoco.readthedocs.io/en/stable/XMLreference.html#actuator-position)、[刚体重力补偿](https://mujoco.readthedocs.io/en/stable/XMLreference.html#body-gravcomp)。
