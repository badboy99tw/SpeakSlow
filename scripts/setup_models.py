"""Download the Whisper GPU model and make the small punctuation model. Files that exist stay."""
import hashlib
import os
import sys
import tempfile
import urllib.request

HF = "https://huggingface.co"
WHISPER = (f"{HF}/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/ggml-large-v3-turbo-q5_0.bin",
           "394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2")
# The author gives no license, so this repository does not include the model. Each user downloads the original.
BERT = "p208p2002/zh-wiki-punctuation-restore"
BERT_REVISION = "53403e4544379dde70eed66f7b699dc48fcff150"
BERT_FILES = {"model.safetensors": "755b93ba2d3bec025d57ccfc390851687be2fb6744d516a5868a3b3bd1c0ff15",
              "config.json": None, "vocab.txt": "45bbac6b341c319adc98a532532882e91a9cefc0329aa57bac9ae761c27b291c"}


def download(url, path, sha256=None):
    print(f"download {url}", flush=True)
    part, digest = path + ".part", hashlib.sha256()
    with urllib.request.urlopen(url, timeout=60) as response, open(part, "wb") as f:
        while chunk := response.read(1 << 20):
            f.write(chunk)
            digest.update(chunk)
    if sha256 and digest.hexdigest() != sha256:
        os.remove(part)
        raise SystemExit(f"Wrong checksum: {url}")
    os.replace(part, path)


def make_punctuation(folder):
    import torch
    from onnxruntime.quantization import QuantType, quantize_dynamic
    from transformers import AutoModelForTokenClassification

    with tempfile.TemporaryDirectory() as temp:
        for name, sha256 in BERT_FILES.items():
            download(f"{HF}/{BERT}/resolve/{BERT_REVISION}/{name}", os.path.join(temp, name), sha256)
        model = AutoModelForTokenClassification.from_pretrained(temp, attn_implementation="eager").eval()

        class Logits(torch.nn.Module):
            def __init__(self):
                super().__init__()
                self.model = model

            def forward(self, input_ids):
                return self.model(input_ids=input_ids, attention_mask=torch.ones_like(input_ids)).logits

        full, small = os.path.join(temp, "full.onnx"), os.path.join(temp, "small.onnx")
        torch.onnx.export(Logits(), (torch.randint(1, 100, (1, 16)),), full, input_names=["input_ids"],
                          output_names=["logits"], dynamic_axes={"input_ids": {1: "n"}, "logits": {1: "n"}},
                          opset_version=17, dynamo=False)
        quantize_dynamic(full, small, weight_type=QuantType.QInt8, per_channel=True)
        import shutil
        shutil.copy(os.path.join(temp, "vocab.txt"), folder)
        shutil.copy(small, os.path.join(folder, "model.int8.onnx.part"))
        os.replace(os.path.join(folder, "model.int8.onnx.part"), os.path.join(folder, "model.int8.onnx"))


def main(models):
    whisper, punctuation = os.path.join(models, "whisper-turbo"), os.path.join(models, "punctuation")
    os.makedirs(whisper, exist_ok=True)
    os.makedirs(punctuation, exist_ok=True)
    path = os.path.join(whisper, os.path.basename(WHISPER[0]))
    if not os.path.exists(path):
        download(WHISPER[0], path, WHISPER[1])
    if not all(os.path.exists(os.path.join(punctuation, name)) for name in ("model.int8.onnx", "vocab.txt")):
        make_punctuation(punctuation)

    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
    from punctuation_model import PunctuationModel
    result = PunctuationModel(punctuation).add("所以這東西到底可不可以用啊為什麼那麼慢啊")
    print(result)
    if result != "所以這東西到底可不可以用啊？為什麼那麼慢啊？":
        raise SystemExit("The punctuation model does not give the expected result.")


if __name__ == "__main__":
    main(sys.argv[1])
