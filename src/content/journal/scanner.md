---
title: 让距离，勾勒出世界。
description: 从一束射线的最近命中点出发，理解传感器朝向、遮挡、未命中与扫描点图之间的关系。
category: 感知观察
number: '011'
example: scanner
---

传感器不需要一次看到完整世界。一束射线先得到一个距离，换一个方向再读一次，许多个离散结果就开始显露出环境的轮廓。

[打开实验 11 · 射线测距与扫描](/lab/scanner/)。测距头从 −0.65 rad 扫向正前方。两组模型只改变前景方块的位置，便于分辨哪个表面挡住了射线。

## 朝向藏在传感器坐标系里

MuJoCo 的 site 型 `rangefinder` 沿传感器局部 **+Z** 方向发射射线。模型把 site 转向水平方向，所以扫描关节角为零时，射线朝世界 +X 方向。

```xml
<site name="beam" pos="0.12 0 0"
      quat="0.70710678 0 0.70710678 0" size="0.007"/>
```

```xml
<sensor>
  <rangefinder name="range" site="beam"/>
</sensor>
```

距离从 site 所在位置开始，而不是从扫描器底座中心开始。本模型中两者相差 0.12 m，这会直接影响你用画面估计距离时的判断。

## 最近表面会挡住更远的表面

当测距头对准 +X，前景方块中心位于 x = 0.8 m，沿 X 的半尺寸为 0.12 m。最近表面在 x = 0.68 m，读数可按下式计算。

```text
0.80 − 0.12 − 0.12 = 0.56 m
中心位置 − 方块半尺寸 − 传感器原点偏移
```

切到「前景移开」，方块移动到 y = 0.5 m。射线这时命中后方墙面，读数变成 1.34 m。传感器沿射线返回最近可见表面的位置。

## 未命中是一种有效结果

射线没有遇到任何几何表面时，MuJoCo 返回 −1。绘制扫描轮廓时要跳过这些样本，否则距离为 −1 的无效点会出现在测距头后方。

Live 里的地面标尺从测距头前端起算，每小格为 0.10 m。两道金色刻度分别对齐前景方块和后方墙面的近端。测距头转向侧面时，应沿射线方向计算斜距。

该模型使用理想几何测距，没有添加测量噪声或反射率模型。更完整的命中与排除规则见[rangefinder 文档](https://mujoco.readthedocs.io/en/stable/XMLreference.html#sensor-rangefinder)。

## 把距离还原成世界坐标点

要形成点图，仅有一个距离还不够。还需要同一时刻的射线原点和朝向：

```python
sensor_id = model.site("beam").id
origin = data.site_xpos[sensor_id].copy()
rotation = data.site_xmat[sensor_id].reshape(3, 3)
direction = rotation[:, 2]  # 局部 +Z 在世界坐标系中的方向
ray_range = data.sensor("range").data[0]
if ray_range >= 0:
    hit_point = origin + ray_range * direction
```

射线方位来自扫描关节的实际角度。测距头由位置执行器驱动，扫描运动可能落后于命令，因此重建命中点时要使用采样时刻的真实朝向。

俯视点图保留世界 X、Y 坐标。圆柱在点图中显露出弧面，方块与墙面则形成线段。

## 让扫描慢下来观察

1. 比较 Live 两组实验停稳后的射线终点，再在文末运行固定朝向的 Python 示例，核对 0.56 m 和 1.34 m。
2. 运行连续扫描脚本，观察射线扫过不同表面的过程。扫描范围 150° 对应约 −75° 到 +75°。
3. 扩大扫描范围，记录哪些方位返回了 −1。
4. 改变角频率，保持同样的采样时间间隔，比较同一段表面上的点密度。
5. 在 Live 中暂停并使用 **Step Fwd**，观察测距头逐步靠近目标朝向。

改变障碍物位置后，应该分别绘制两组采样点，以免把不同环境中的表面合并成错误轮廓。这个点图只记录直接测量结果。

## 带回本地

下载[完整示例](/examples/studies/scanner.zip)，或[单独查看 XML](/examples/studies/scanner.xml)。

```bash
pip install mujoco==3.15.0 numpy
python study.py --example scanner
python study.py --example scanner --mode fixed --headless --duration 1
python study.py --example scanner --mode fixed --y 0.5 --headless --duration 1
```

终端输出包含距离、实际方位和命中标记。把这些数与模型尺寸对照，往往比先画一张漂亮的点图更能发现坐标系、原点或采样时刻的问题。
