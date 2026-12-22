"""Run: python test/test_backend_text.py"""
import os
import sys
import unittest

import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))
from punctuation_model import insert_marks, needs_punctuation
from sherpa_server import SherpaServer


class Punctuation(unittest.TestCase):
    def test_only_text_with_few_marks_needs_the_model(self):
        self.assertTrue(needs_punctuation("我等一下要先去開會下午再回你"))
        self.assertFalse(needs_punctuation("我等一下要先去開會，下午再回你。"))
        self.assertFalse(needs_punctuation("好"))
        self.assertFalse(needs_punctuation("this text has no Chinese words in it at all"))

    def test_marks_do_not_change_words(self):
        self.assertEqual(insert_marks("這個 failed reason 沒顯示", {9: "，", 16: "，"}), "這個 failed reason，沒顯示")
        self.assertEqual(insert_marks("好，走吧", {1: "。", 4: "。"}), "好，走吧。")


class FullWidthMarks(unittest.TestCase):
    def test_a_mark_next_to_chinese_is_full_width(self):
        self.assertEqual(SherpaServer._full_width_marks("用 Slack, 好嗎? Hello, world 1,000"), "用 Slack，好嗎？ Hello, world 1,000")


class Precog(unittest.TestCase):
    def groups(self, seconds_fed):
        import queue
        server = SherpaServer.__new__(SherpaServer)
        server.whisper_turbo = True
        p = {"queue": queue.Queue(), "seg_count": 0, "pending": None, "held": [], "fed_samples": 0}
        for fed in range(6, seconds_fed + 1, 6):
            p["fed_samples"] = fed * 16000
            server._precog_queue(p, [np.zeros(5 * 16000, dtype=np.float32)])
        server._precog_queue(p, [], final=True)
        return [len(p["queue"].get()[1]) / 16000 for _ in range(p["seg_count"])]

    def test_a_short_recording_is_not_divided(self):
        self.assertEqual(self.groups(24), [])

    def test_a_long_recording_keeps_all_speech(self):
        groups = self.groups(60)
        self.assertGreater(len(groups), 1)
        self.assertGreaterEqual(sum(groups), 50)
        self.assertLessEqual(max(groups), 28)


if __name__ == "__main__":
    unittest.main()
