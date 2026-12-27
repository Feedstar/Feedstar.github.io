---
title: 弹簧硬了四倍，周期缩短多少？
description: 用滑台连续两次经过平衡点的时刻测周期，再用质量和刚度校验读数。
category: 线性振动
number: '012'
example: spring
---

把滑台往右拉出 36 cm，松手。让它往返一次，凭肉眼很容易把「第二次经过中线」当成一个周期。可它上一次向左，这一次向右，速度的符号变了。

在[实验 12 · 弹簧与固有频率](/lab/spring/)里，我用一条最简单的计时规则消除这个歧义。**只数向左穿过中线的时刻。**

## 从两次过零读出周期

模型把平衡点设为关节零位。`left_pos` 是滑台中心离平衡点的有符号距离，`left_vel` 是水平速度。两次相邻采样从正变负，就发生了一次向左穿越。两点间做线性插值，通常比直接拿后一帧计时更准。

从实验页下载 A、B 两份 XML 和采样脚本，分别运行 `python measure.py spring-a.xml --out a.csv` 和对应的 B 组命令。

```python
import csv

def period(path):
    with open(path, encoding="utf-8") as file:
        rows = [(float(r["seconds"]), float(r["left_pos"]))
                for r in csv.DictReader(file)]
    events = [t + (u - t) * x / (x - y)
              for (t, x), (u, y) in zip(rows, rows[1:])
              if x > 0 >= y]
    return events[1] - events[0]

print(period("a.csv"), period("b.csv"))
```

两组读数约为 **1.571 s** 和 **0.785 s**。用动画计时也能看出这个比例，前提是使用 Live 内的仿真时钟。把播放速度调慢，真实等待时间就会变长。

## 周期为什么只缩短一半

滑台的质量是 1 kg。弹簧的恢复力与位移成正比，方向相反。把牛顿第二定律写成单个坐标的方程，就有

```text
m x″ + k x = 0
ω = √(k / m)
T = 2π / ω
```

A 组刚度为 16 N/m，角频率为 4 rad/s。B 组刚度为 64 N/m，角频率为 8 rad/s。刚度出现在平方根里，这就是四倍刚度只带来两倍频率的原因。

## 还有两件事变了

第一次经过平衡点时，速度大小是初始位移乘以角频率，分别为 1.44 和 2.88 m/s。释放前储存的弹性势能是 kx²/2，分别为 1.0368 和 4.1472 J。相同的拉开距离给了 B 组更多能量。

想单独改变能量，可以把 A 的初始位移从 0.36 m 改为 0.18 m。对这里的线性、无阻尼模型，周期应保持不变。再把它接到[另一个滑台](/journal/coupling/)上，单一周期就很难描述一个滑块的动作了。
