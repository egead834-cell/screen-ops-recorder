# ScreenOpsRecorder

录制桌面操作并生成可供多模态大模型分析的注释截图。

## 项目说明

ScreenOpsRecorder 是一个 Windows 桌面工具：开启后截取屏幕截图，同步记录鼠标移动/点击和键盘输入事件，关闭后将所有事件以时间轴注释叠加到原始截图上，生成一张可供多模态大模型理解操作过程的可视化图像。

## 依赖说明

- 需要 **Windows** 环境（使用 pywin32 进行原生截图）
- Python 3.x

## 安装步骤

```bash
pip install -r requirements.txt
```

## 使用方式

### 单段录制

```bash
python main.py
```

1. 运行后提示"按 Enter 开始录制..."
2. 按 Enter 开始录制
3. 再次按 Enter 停止录制，自动生成注释图
4. 输出注释图路径和事件统计摘要

### 多段录制

```bash
python main.py --multi
```

1. 每次按 Enter 开始新段录制，再次按 Enter 结束本段并生成注释图
2. 输入 `q` 然后 Enter 退出多段录制模式
3. 退出时输出所有生成的图片路径列表，并保存 `output/session_<timestamp>.txt`

## 输出文件

- `output/<timestamp>_base.png` — 录制开始时的原始截图
- `output/<timestamp>_annotated.png` — 叠加操作注释的可视化图像
- `output/session_<timestamp>.txt` — 多段录制会话索引（仅 --multi 模式）
