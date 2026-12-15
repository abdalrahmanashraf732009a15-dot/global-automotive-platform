#!/usr/bin/env python3
"""The watermark verdict must come from the run, on both a clean image and a watermarked one.

Order 023 B.2 asks for two proofs: a preview with no watermark has to come back
"no watermark detected", and the BMW preview has to come back "watermark 'HUM3D' detected" -
both produced by the detector, not written into the script.

The images are the committed thumbnails under docs/reports/evidence/wp7/thumbs/, and the
checker's own functions do the work, so this test exercises exactly what the pipeline runs.

Run: python3 scripts/3d/test_ocr_verdicts.py
"""

from __future__ import annotations

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from check_thumbnails import (  # noqa: E402
    OcrUnavailable,
    classify,
    judge,
    ocr,
    plate_watermark,
    require_ocr,
)

THUMBS = Path("docs/reports/evidence/wp7/thumbs")
BMW = "d66ebd8f1a3e4b4f93ce7d6c210c8125"
HONDA = "84a92c8e57344dfc8ac175438267f51c"


def verdict_for(uid: str) -> tuple[str, str]:
    path = THUMBS / f"{uid}.jpg"
    if not path.exists():
        raise unittest.SkipTest(f"{path} is missing")
    text, _attempts = ocr(path)
    from PIL import Image

    with Image.open(path) as image:
        metrics = classify(image)
    return judge("", 200, b"x", metrics, text)


class WatermarkVerdicts(unittest.TestCase):
    def setUp(self) -> None:
        try:
            require_ocr()
        except OcrUnavailable as exc:
            raise unittest.SkipTest(str(exc))

    def test_a_clean_preview_reports_no_watermark(self) -> None:
        verdict, note = verdict_for(HONDA)
        self.assertTrue(verdict.startswith("valid"), f"Honda preview was refused: {verdict} / {note}")
        self.assertIn("no watermark detected", note)

    def test_the_bmw_preview_reports_the_hum3d_watermark(self) -> None:
        verdict, note = verdict_for(BMW)
        self.assertEqual(verdict, "rejected:watermark")
        self.assertIn("watermark 'HUM3D' detected", note)

    def test_the_plate_rule_names_the_three_vendor_marks(self) -> None:
        self.assertEqual(plate_watermark("P HUM3D ms"), "HUM3D")
        self.assertEqual(plate_watermark("HUN3D"), "HUM3D")
        self.assertEqual(plate_watermark("um3d"), "HUM3D")
        self.assertEqual(plate_watermark("humster3d.com"), "HUMSTER3D")
        self.assertEqual(plate_watermark("humster"), "HUMSTER")
        self.assertIsNone(plate_watermark("bmw 3 series 2023"))


if __name__ == "__main__":
    unittest.main(verbosity=2)
