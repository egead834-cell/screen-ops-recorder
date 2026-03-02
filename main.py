import argparse
import json
import re
import time
from datetime import datetime
from pathlib import Path

from src.recorder import Recorder
from src.visualizer import Visualizer


def _record_segment(recorder, seg_num, session_timestamp):
    """Record one segment, generate annotated image and session JSON."""
    print(f"[第{seg_num}段] 录制中... 按 Enter 停止本段。")
    recorder.start()

    input()
    stop_time = time.time()
    events = recorder.stop()

    screenshot_path = recorder.base_image_path
    annotated_path = str(
        Path("output") / f"{session_timestamp}_seg{seg_num}_annotated.png"
    )
    Visualizer(screenshot_path, events).render(annotated_path)

    duration = round(stop_time - recorder._start_time, 3)
    session_data = {
        "screenshot_path": screenshot_path,
        "events": events,
        "start_time": recorder._start_time,
        "duration": duration,
    }
    json_path = Path("output") / f"{session_timestamp}_seg{seg_num}_session.json"
    json_path.write_text(json.dumps(session_data, ensure_ascii=False, indent=2))

    abs_annotated = str(Path(annotated_path).resolve())
    print(abs_annotated)
    return abs_annotated


def run_single():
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


def run_multi():
    session_timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    print("多段录制模式。按 Enter 开始新段录制，录制中再按 Enter 结束本段。输入 q 后按 Enter 退出。")

    seg_num = 0
    annotated_paths = []

    while True:
        user_input = input()
        if user_input.strip().lower() == "q":
            break

        seg_num += 1
        recorder = Recorder(output_dir="output")
        path = _record_segment(recorder, seg_num, session_timestamp)
        annotated_paths.append(path)

    print("\n所有生成的注释图：")
    for p in annotated_paths:
        print(p)

    summary_path = Path("output") / f"session_{session_timestamp}.txt"
    summary_path.write_text("\n".join(annotated_paths) + ("\n" if annotated_paths else ""))
    print(str(summary_path.resolve()))


def main():
    parser = argparse.ArgumentParser(description="ScreenOpsRecorder")
    parser.add_argument("--multi", action="store_true", help="多段录制模式")
    args = parser.parse_args()

    if args.multi:
        run_multi()
    else:
        run_single()


if __name__ == "__main__":
    main()
