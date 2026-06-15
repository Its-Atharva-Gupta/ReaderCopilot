import urllib.request

import cv2
import numpy as np


def has_red_pen(image_url: str, threshold: float = 0.008) -> bool:
    try:
        response = urllib.request.urlopen(image_url, timeout=10)
        image_bytes = response.read()
        image_array = np.frombuffer(image_bytes, np.uint8)
        image = cv2.imdecode(image_array, cv2.IMREAD_COLOR)
        if image is None:
            return False

        hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
        lower1, upper1 = np.array([0, 80, 50]), np.array([10, 255, 255])
        lower2, upper2 = np.array([165, 80, 50]), np.array([180, 255, 255])
        mask = cv2.inRange(hsv, lower1, upper1) | cv2.inRange(hsv, lower2, upper2)
        ratio = np.sum(mask > 0) / (image.shape[0] * image.shape[1])
        return float(ratio) > threshold
    except Exception:
        return False
