import json
import re
import time
from pathlib import Path

from src.recorder import Recorder
from src.visualizer import Visualizer


def main():
    recorder = Recorder(output_dir="output")

    input("按 Enter 开始录制...")
    print("录制中... 再次按 Enter 停止。")
    recorder.start()

    input()  # wait for second Enter
    stop_time = time.time()
    events = recorder.stop()

    print("正在生成注释图...")

    screenshot_path = recorder.base_image_path
    stem = Path(screenshot_path).stem  # e.g. "20240101_120000_base"
    m = re.search(r"(\d{8}_\d{6})", stem)
    timestamp = m.group(1) if m else stem

    annotated_path = str(Path("output") / f"{timestamp}_annotated.png")
    Visualizer(screenshot_path, events).render(annotated_path)

    abs_annotated = str(Path(annotated_path).resolve())
    print(abs_annotated)

    move_count = sum(1 for e in events if e["type"] == "mouse_move")
    click_count = sum(1 for e in events if e["type"] == "mouse_click")
    key_count = sum(1 for e in events if e["type"] == "key_press")
    print(f"鼠标移动事件: {move_count} 次")
    print(f"鼠标点击事件: {click_count} 次")
    print(f"键盘输入事件: {key_count} 次")

    duration = round(stop_time - recorder._start_time, 3)
    session_data = {
        "screenshot_path": screenshot_path,
        "events": events,
        "start_time": recorder._start_time,
        "duration": duration,
    }
    session_path = Path("output") / f"{timestamp}_session.json"
    session_path.write_text(json.dumps(session_data, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
