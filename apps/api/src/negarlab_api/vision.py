from __future__ import annotations

import cv2
import numpy as np

from .errors import ApiError


def _decode(png: bytes) -> np.ndarray:
    image = cv2.imdecode(np.frombuffer(png, np.uint8), cv2.IMREAD_UNCHANGED)
    if image is None or image.ndim != 3:
        raise ApiError("invalid_image", 415, "Image could not be decoded")
    if image.shape[2] == 3:
        return cv2.cvtColor(image, cv2.COLOR_BGR2BGRA)
    if image.shape[2] != 4:
        raise ApiError("invalid_image", 415, "Image could not be decoded")
    return image


def _encode(image: np.ndarray) -> bytes:
    if image.ndim == 3 and image.shape[2] == 3:
        image = cv2.cvtColor(image, cv2.COLOR_BGR2BGRA)
    ok, encoded = cv2.imencode(".png", image)
    if not ok:
        raise ApiError("encode_failed", 500, "Image could not be encoded")
    return encoded.tobytes()


def watershed(png: bytes, min_distance: int, threshold_scale: float) -> bytes:
    bgra = _decode(png)
    bgr = cv2.cvtColor(bgra, cv2.COLOR_BGRA2BGR)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    _, binary = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    distance = cv2.distanceTransform(binary, cv2.DIST_L2, 5)
    maximum = cv2.minMaxLoc(distance)[1]
    cutoff = max(float(min_distance), threshold_scale * 0.5 * maximum)
    sure_foreground = (distance > cutoff).astype(np.uint8)
    kernel = np.ones((3, 3), np.uint8)
    sure_background = cv2.dilate(binary, kernel, iterations=3)
    _, markers = cv2.connectedComponents(sure_foreground)
    markers = markers + 1
    unknown = cv2.subtract(sure_background, sure_foreground)
    markers[unknown == 255] = 0
    cv2.watershed(bgr, markers)
    bgr[markers == -1] = (0, 0, 255)
    return _encode(bgr)


def hough_circles(
    png: bytes,
    min_dist: int,
    param2: int,
    min_radius: int,
    max_radius: int,
) -> bytes:
    bgra = _decode(png)
    bgr = cv2.cvtColor(bgra, cv2.COLOR_BGRA2BGR)
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    blurred = cv2.medianBlur(gray, 5)
    circles = cv2.HoughCircles(
        blurred,
        cv2.HOUGH_GRADIENT,
        dp=1,
        minDist=min_dist,
        param1=100,
        param2=param2,
        minRadius=min_radius,
        maxRadius=max_radius,
    )
    if circles is not None:
        for x, y, radius in np.round(circles[0]).astype(int):
            cv2.circle(bgr, (int(x), int(y)), int(radius), (0, 255, 0), 2)
            cv2.circle(bgr, (int(x), int(y)), 3, (0, 0, 255), -1)
    return _encode(bgr)


def template_match(png: bytes, x: int, y: int, size: int) -> bytes:
    bgra = _decode(png)
    bgr = cv2.cvtColor(bgra, cv2.COLOR_BGRA2BGR)
    height, width = bgr.shape[:2]
    x0 = min(max(x, 0), max(0, width - 1))
    y0 = min(max(y, 0), max(0, height - 1))
    x1 = min(width, x0 + size)
    y1 = min(height, y0 + size)
    if x1 - x0 < 8 or y1 - y0 < 8:
        raise ApiError("invalid_template", 422, "Template must be at least 8x8")
    template = bgr[y0:y1, x0:x1]
    result = cv2.matchTemplate(bgr, template, cv2.TM_CCOEFF_NORMED)
    _, _, _, maximum = cv2.minMaxLoc(result)
    cv2.rectangle(
        bgr,
        maximum,
        (maximum[0] + template.shape[1], maximum[1] + template.shape[0]),
        (0, 0, 255),
        2,
    )
    return _encode(bgr)


def orb_matches(png: bytes, nfeatures: int, rotate: float, scale: float) -> bytes:
    bgra = _decode(png)
    bgr = cv2.cvtColor(bgra, cv2.COLOR_BGRA2BGR)
    height, width = bgr.shape[:2]
    center = (width / 2, height / 2)
    matrix = cv2.getRotationMatrix2D(center, rotate, scale)
    transformed = cv2.warpAffine(bgr, matrix, (width, height))
    orb = cv2.ORB_create(nfeatures)  # type: ignore[attr-defined]
    keypoints1, descriptors1 = orb.detectAndCompute(bgr, None)
    keypoints2, descriptors2 = orb.detectAndCompute(transformed, None)
    if descriptors1 is None or descriptors2 is None:
        canvas = np.hstack([bgr, transformed])
        return _encode(canvas)
    matcher = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    matches = sorted(matcher.match(descriptors1, descriptors2), key=lambda match: match.distance)
    canvas = cv2.drawMatches(
        bgr,
        keypoints1,
        transformed,
        keypoints2,
        matches[:50],
        None,
        flags=cv2.DrawMatchesFlags_NOT_DRAW_SINGLE_POINTS,
    )
    return _encode(canvas)
