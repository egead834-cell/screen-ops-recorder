import time
from datetime import datetime
from pathlib import Path

from PIL import ImageGrab
from pynput import mouse, keyboard


class Recorder:
    def __init__(self, output_dir: str = "output"):
        self.output_dir = Path(output_dir)
        self.output_dir.mkdir(exist_ok=True)
        self._events = []
        self._start_time = None
        self._base_image_path = None
        self._mouse_listener = None
        self._keyboard_listener = None

    def start(self) -> str:
        self._events = []
        self._start_time = time.time()
        timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")

        # Take full-screen screenshot
        screenshot = ImageGrab.grab()
        self._base_image_path = str(self.output_dir / f"{timestamp}_base.png")
        screenshot.save(self._base_image_path)

        # Start mouse listener
        self._mouse_listener = mouse.Listener(
            on_move=self._on_move,
            on_click=self._on_click,
        )
        self._mouse_listener.start()

        # Start keyboard listener
        self._keyboard_listener = keyboard.Listener(
            on_press=self._on_press,
        )
        self._keyboard_listener.start()

        return self._base_image_path

    def stop(self) -> list:
        if self._mouse_listener:
            self._mouse_listener.stop()
            self._mouse_listener = None

        if self._keyboard_listener:
            self._keyboard_listener.stop()
            self._keyboard_listener = None

        return list(self._events)

    def _elapsed(self) -> float:
        return round(time.time() - self._start_time, 3)

    def _on_move(self, x: int, y: int):
        self._events.append({
            "type": "mouse_move",
            "timestamp": self._elapsed(),
            "data": {"x": x, "y": y},
        })

    def _on_click(self, x: int, y: int, button: mouse.Button, pressed: bool):
        if pressed:
            self._events.append({
                "type": "mouse_click",
                "timestamp": self._elapsed(),
                "data": {
                    "x": x,
                    "y": y,
                    "button": button.name,
                },
            })

    def _on_press(self, key):
        try:
            key_name = key.char
        except AttributeError:
            key_name = str(key).replace("Key.", "")

        self._events.append({
            "type": "key_press",
            "timestamp": self._elapsed(),
            "data": {"key": key_name},
        })

    @property
    def base_image_path(self) -> str:
        return self._base_image_path
