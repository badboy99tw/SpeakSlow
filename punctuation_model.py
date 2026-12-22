"""Add punctuation to Chinese text with a small BERT model. The words never change."""
import os
import re

_LABELS = ("", "，", "、", "。", "？", "！", "；")
_MARKS = set("，、。？！；：,?!;:…")
_CJK = r"\u3400-\u9fff"
_TOKEN = re.compile(rf"[{_CJK}]|[A-Za-z0-9]+|[^\s{_CJK}A-Za-z0-9]")
_UNIT = re.compile(rf"[{_CJK}]|[A-Za-z0-9]+")
_WINDOW, _CONTEXT = 400, 40


def needs_punctuation(text, units_per_mark=15, min_units=8):
    """Whisper sometimes gives good punctuation. Use the model only when marks are rare."""
    if not re.search(f"[{_CJK}]", text):
        return False
    units = len(_UNIT.findall(text))
    marks = len(re.findall(r"[，、。？！；：]+|[,?!;:](?=\s|$|[\u3400-\u9fff])", text))
    return units >= min_units and (marks == 0 or units / (marks + 1) > units_per_mark)


def insert_marks(text, marks):
    """Put marks after the given end positions. Keep the marks that are already there."""
    out, last = [], 0
    for end, mark in sorted(marks.items()):
        before, after = text[end - 1:end], text[end:].lstrip()[:1]
        if not mark or before in _MARKS or after in _MARKS or after in set("」』）)]\"'.-_/"):
            continue
        # Do not divide an English phrase, for example "failed reason".
        if before.isascii() and before.isalnum() and after.isascii() and after.isalnum():
            continue
        out.append(text[last:end] + mark)
        last = end
        while last < len(text) and text[last] == " ":
            last += 1
    return "".join(out) + text[last:]


class PunctuationModel:
    def __init__(self, folder, threads=2):
        import onnxruntime
        with open(os.path.join(folder, "vocab.txt"), encoding="utf-8") as f:
            self.vocab = {line.rstrip("\n"): i for i, line in enumerate(f)}
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = threads
        self.session = onnxruntime.InferenceSession(
            os.path.join(folder, "model.int8.onnx"), options, providers=["CPUExecutionProvider"])

    def _tokens(self, text):
        """Return (token id, end position). A word that is not in the vocabulary is one [UNK]."""
        tokens = []
        for match in _TOKEN.finditer(text):
            word, start, pieces = match.group(), 0, []
            if word in _MARKS:
                continue  # The model learned from text without marks.
            while start < len(word):
                for end in range(len(word), start, -1):
                    piece = ("##" if start else "") + word[start:end]
                    if piece in self.vocab:
                        pieces.append((self.vocab[piece], match.start() + end))
                        start = end
                        break
                else:
                    pieces = [(self.vocab["[UNK]"], match.end())]
                    break
            tokens.extend(pieces)
        return tokens

    def add(self, text):
        import numpy as np
        tokens, marks = self._tokens(text), {}
        for start in range(0, len(tokens), _WINDOW):
            left = max(0, start - _CONTEXT)
            part = tokens[left:start + _WINDOW + _CONTEXT]
            ids = [self.vocab["[CLS]"], *(i for i, _ in part), self.vocab["[SEP]"]]
            labels = self.session.run(None, {"input_ids": np.array([ids], dtype=np.int64)})[0][0].argmax(-1)[1:-1]
            for (_, end), label in list(zip(part, labels))[start - left:start - left + _WINDOW]:
                marks[end] = _LABELS[int(label)]
        return insert_marks(text, marks)
