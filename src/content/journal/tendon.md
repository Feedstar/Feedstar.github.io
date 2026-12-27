---
title: 力，沿着一条线传递。
description: 让一根绕过导向轮的空间腱牵动滑块，对照刚度、阻尼与负载，观察力传递中的伸长、迟滞和振荡。
category: 传动观察
number: '010'
example: tendon
---

刚性连杆容易让人产生一种直觉：一端动了，另一端也应该立刻按比例移动。加入弹性后，传动过程本身就成为值得观察的对象。

[打开实验 10 · 腱传动与弹性](/lab/tendon/)。左侧滑块安装了执行器，右侧金色滑块是负载，中间的浅色腱绕过圆柱形导向件。

## 腱首先是一条路径

MuJoCo 的空间腱用 site 确定端点，用 geom 描述绕行障碍。它的长度会随着端点位置和绕行路径改变。

```xml
<tendon>
  <spatial name="elastic" stiffness="120" damping="2" width="0.004">
    <site site="anchor"/>
    <geom geom="guide" sidesite="wrap_side"/>
    <site site="load_end"/>
  </spatial>
</tendon>
```

`wrap_side` 让路径从圆柱的指定一侧绕过，减少对称路径之间的歧义。模型根据切点和圆柱表面的弧段计算腱长。具体规则可查阅[空间腱说明](https://mujoco.readthedocs.io/en/stable/XMLreference.html#tendon-spatial)。

本实验中的导向件固定不动，没有额外模拟转轮轴承的惯量或摩擦。

## 伸长产生恢复力

XML 没有另设弹簧参考长度，编译时使用初始路径长度。我们从无伸长的静止状态开始，随后让驱动端向左移动。

```text
extension = length − reference_length
passive_force = −stiffness × extension − damping × length_rate
```

负号表示力倾向于缩短被拉长的路径。这里的腱被动力采用带符号的约定，负值表示拉伸时的恢复作用，单位为 N。执行器驱动力和关节限位反力另行计算。

该空间腱同时允许拉伸与压缩。它是路径长度上的弹簧和阻尼模型，没有把路径离散成柔性绳段，也没有模拟绳子下垂、打结或自碰撞。

## 为什么负载没有走同样远

金色滑块的滑动关节上还有一个 18 N/m 的回位弹簧。它把负载拉回初始位置，与腱产生的作用共同决定平衡。

因此，腱刚度较低时，驱动端的一部分位移变成腱的伸长，负载最终位移可能更小。提高腱刚度通常能让更多位移传递到负载，但也会改变振荡频率。

驱动端本身由有限增益、有限推力的位置执行器控制。比较传动结果时，先记录驱动端的**实际位移**，再对照负载位移，避免把驱动误差算进腱的伸长量。

## 用相同起点比较参数

1. 在「腱阻尼 0.2」下启动 Live。驱动端向左牵引 0.10 m，观察右侧负载的滞后与回弹。
2. 切换到「腱阻尼 5」。保持刚度 120 N/m、负载质量和驱动行程一致，比较回弹次数与稳定时间。
3. 在 Python 示例中单独改变负载质量，观察相同牵引动作下的响应。
4. 使用 `--mode wave` 开启周期牵引，逐渐提高往复角频率，观察两端的幅值差和相位差。

Live 的两组模型只改变腱的阻尼。文末另给出两组同时改变刚度和阻尼的例子，用于观察不同负载响应。

## 从传感器读取长度和速度

```xml
<sensor>
  <tendonpos name="length" tendon="elastic"/>
  <tendonvel name="rate" tendon="elastic"/>
</sensor>
```

在 Python 中可以按名字读取，避免把传感器编号误当成数组起始位置：

```python
length = data.sensor("length").data[0]
length_rate = data.sensor("rate").data[0]
reference = model.tendon_lengthspring[0, 0]
extension = length - reference
```

比较代码里的长度与伸长量时，先换算单位。0.01 m 与 10 mm 代表同一段距离。

## 带回本地

下载[完整示例](/examples/studies/tendon.zip)，或[单独查看 XML](/examples/studies/tendon.xml)。

```bash
pip install mujoco==3.15.0 numpy
python study.py --example tendon --stiffness 50 --damping 0.2
python study.py --example tendon --stiffness 240 --damping 5
python study.py --example tendon --mode wave --mass 2 --rate 1.5
```

无图形桌面时追加 `--headless --duration 12`。输出依次包含腱长度、伸长与带符号的腱被动力。下一篇[射线测距与扫描](/journal/scanner/)会把视线移到模型之外，用距离测量观察环境。
