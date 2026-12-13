"""
Writes docs/own-model-colab.ipynb (the Google Colab notebook) from the cell texts below.

    python scripts/make_colab_notebook.py

NOT RUN ON A GPU: this only writes the notebook file. Nobody on the Scriber team has executed the notebook
on Colab, so any step may need small adjustments (library versions move quickly). Edit the cells here, then
re-run this script, so the notebook and this file never drift apart.
"""
import json
from pathlib import Path

MD = "markdown"
CODE = "code"
CELLS = []


def md(text):
    CELLS.append((MD, text.strip("\n")))


def code(text):
    CELLS.append((CODE, text.strip("\n")))


md(r"""
# Train Scriber's own small quote model (free Colab)

This notebook teaches a small, open model (**Qwen2.5-0.5B-Instruct**, Apache-2.0 licence) to write short quotes in the Scriber voice, using your **406 reviewed quotes**. At the end it puts the result in **your own free Hugging Face account**, so the app can download it once and run it on the person's own device.

**Please read first**
- Nothing in this notebook has been run for you. *You* run it, top to bottom, one cell at a time (click the play button on the left of each cell, wait for it to finish, then go to the next).
- It is a **style adaptation** with about 400 quotes. It can still write odd or copied sentences. **You must read the 12 sample outputs in step 5 yourself** before you upload anything. No score can replace that.
- It is **not medical advice** and not a counsellor. The app's crisis check always runs before any model.
- Free Colab limits (GPU hours, session length) change. If the session disconnects, just start again from the top.

**Before you start (on your computer):** in the Scriber project run `npm run export:finetune`. It creates `exports/train.jsonl` and `exports/val.jsonl`. You will upload those two files in step 2.
""")

md(r"""
## Step 0. Turn on the free GPU

In the menu: **Runtime -> Change runtime type -> T4 GPU -> Save**. Then run the cell below. It must say a GPU was found.
""")
code(r"""
import torch
print("GPU found:", torch.cuda.is_available())
if torch.cuda.is_available():
    print("GPU name:", torch.cuda.get_device_name(0))
else:
    print("No GPU. Go to Runtime -> Change runtime type and choose T4 GPU, then run this cell again.")
""")

md(r"""
## Step 1. Install the tools

This installs the libraries (about 2 to 4 minutes). Versions are only loosely pinned on purpose: libraries in this area change quickly.

**If Colab says "Restart session" or "Restart runtime" after this cell, click it**, then run **Step 0 and Step 1 once more** and continue with Step 2.
""")
code(r"""
%pip install -q -U "transformers>=4.46" "peft>=0.13" "trl>=0.12" "datasets>=3.0" "accelerate>=1.0" "bitsandbytes" "optimum[onnxruntime]" "onnx>=1.16" "onnxruntime>=1.19" "huggingface_hub>=0.26"
""")

md(r"""
## Step 2. Upload your two data files

Click **Choose files** in the cell output and pick `train.jsonl` and `val.jsonl` (from the `exports` folder in the project). Nothing else should be uploaded. These files contain only the reviewed Scriber quotes and invented situations, no real user messages.
""")
code(r"""
from google.colab import files
import os, json

uploaded = files.upload()
for name in ("train.jsonl", "val.jsonl"):
    assert os.path.exists(name), f"{name} is missing: upload it and run this cell again"

def count(path):
    with open(path, encoding="utf8") as handle:
        return sum(1 for line in handle if line.strip())

print("training examples:", count("train.jsonl"), "| validation examples:", count("val.jsonl"))
first = json.loads(open("train.jsonl", encoding="utf8").readline())
print("one example:")
for message in first["messages"]:
    print(" ", message["role"], ":", message["content"][:140])
SYSTEM_PROMPT = first["messages"][0]["content"]
""")

md(r"""
## Step 3. Teach the model (LoRA fine-tuning)

We do **not** retrain the whole model. We train a small add-on called a LoRA adapter, which is cheap and safe for a tiny dataset. Settings are deliberately conservative: rank 16, learning rate 0.0002, 3 passes (epochs) over the data, short texts (256 tokens).

While it runs you will see a **loss** number. Lower is better, and it should go down. At the end of each pass it also prints the loss on the held-out **validation** examples. If the validation loss starts going *up* while the training loss keeps going down, the model is memorising your quotes (see the troubleshooting note at the end).
""")
code(r"""
import inspect, torch
from datasets import load_dataset
from peft import LoraConfig
from transformers import AutoModelForCausalLM, AutoTokenizer
from trl import SFTConfig, SFTTrainer

BASE = "Qwen/Qwen2.5-0.5B-Instruct"   # Apache-2.0 licence
tokenizer = AutoTokenizer.from_pretrained(BASE)
if tokenizer.pad_token is None:
    tokenizer.pad_token = tokenizer.eos_token

# Turn each chat example into one text, exactly as the model expects chat to look.
def to_text(example):
    return {"text": tokenizer.apply_chat_template(example["messages"], tokenize=False)}

data = load_dataset("json", data_files={"train": "train.jsonl", "validation": "val.jsonl"})
data = data.map(to_text, remove_columns=data["train"].column_names)

# T4 cards do not support bf16, so: full-precision weights + fp16 maths. Newer GPUs use bf16.
use_bf16 = torch.cuda.is_available() and torch.cuda.get_device_capability(0)[0] >= 8   # T4 is 7.5: fp16
model = AutoModelForCausalLM.from_pretrained(BASE, torch_dtype=torch.float32)

lora = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05, target_modules="all-linear", task_type="CAUSAL_LM")

config_kwargs = dict(
    output_dir="scriber-lora", num_train_epochs=3, per_device_train_batch_size=8, gradient_accumulation_steps=2,
    learning_rate=2e-4, lr_scheduler_type="cosine", warmup_steps=8, logging_steps=10,
    eval_strategy="epoch", save_strategy="epoch", save_total_limit=2, load_best_model_at_end=True,
    metric_for_best_model="eval_loss", bf16=use_bf16, fp16=not use_bf16, report_to="none", seed=7,
    dataset_text_field="text",
)
# trl renamed some options between versions: pick whichever this version knows.
config_fields = set(inspect.signature(SFTConfig.__init__).parameters)
config_kwargs["max_length" if "max_length" in config_fields else "max_seq_length"] = 256
config = SFTConfig(**config_kwargs)
config._n_gpu = 1   # Kaggle T4 x2: train on one GPU

trainer_kwargs = dict(model=model, args=config, train_dataset=data["train"], eval_dataset=data["validation"], peft_config=lora)
trainer_fields = set(inspect.signature(SFTTrainer.__init__).parameters)
trainer_kwargs["processing_class" if "processing_class" in trainer_fields else "tokenizer"] = tokenizer
trainer = SFTTrainer(**trainer_kwargs)

trainer.train()
print("Final validation numbers:", trainer.evaluate())
""")

md(r"""
## Step 4. Merge the add-on into the model and save it

The adapter is folded into the base model so that one normal model folder (`merged`) exists. This is what gets converted for the browser.
""")
code(r"""
import gc
merged = trainer.model.merge_and_unload()
merged = merged.to(torch.float32)
merged.save_pretrained("merged", safe_serialization=True)
tokenizer.save_pretrained("merged")
print("saved to ./merged")
!ls -la merged
""")

md(r"""
## Step 5. READ THE SAMPLES (this step is yours)

The cell below asks the new model for **12 quotes** for different moods and situations, and prints them. **Read every one slowly.** For each, ask:

- Is it kind and honest? Does it speak *to* the person ("you")?
- Is it **original**, or an exact copy of one of your 406 quotes? (Some copying is expected with a small dataset; mostly copying means the model adds nothing.)
- No religion, no blame, no medical advice, no "I", no questions, no "thank you for...", no instructions to write something.
- Does it make **sense** for the situation? A sentence can follow all the rules and still be nonsense.

If most of the 12 are bad, **stop here and do not upload.** Try again with more epochs only if the validation loss was still falling, or fewer epochs if it was rising, or tell the developer. The app's own strict checks run later, but they cannot judge meaning. You can.
""")
code(r"""
import torch
SAMPLES = [
    ("calm", "comfort", "I finally finished everything on my list and the house is quiet."),
    ("anxious", "comfort", "I have an interview tomorrow and I cannot stop thinking about it."),
    ("unmotivated", "push", "I keep telling myself I will start tomorrow."),
    ("heartbroken", "comfort", "He left without saying goodbye and I keep checking my phone."),
    ("angry", "perspective", "My cousin took credit for my work at the family business."),
    ("lonely", "comfort", "I moved to a new city for work and I do not know anyone here."),
    ("proud", "push", "I finally paid my school fees without asking anyone for help."),
    ("overwhelmed", "perspective", "Work, church, my sister is sick, and I am behind on rent."),
    ("hopeful", "push", "I applied for a scholarship abroad and now I wait."),
    ("grateful", "comfort", "My mother sold her goats so I could finish university."),
    ("anxious", "perspective", "Everyone on Instagram seems to be doing better than me."),
    ("unmotivated", "comfort", "I woke up tired again and nothing feels worth the effort."),
]
merged.eval()
tokenizer.padding_side = "left"
device = next(merged.parameters()).device
for number, (mood, intent, situation) in enumerate(SAMPLES, 1):
    user = f'Mood: {mood}\nIntent: {intent}\nThey wrote: "{situation}"'
    messages = [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user}]
    ids = tokenizer(tokenizer.apply_chat_template(messages, add_generation_prompt=True, tokenize=False), return_tensors="pt").input_ids.to(device)
    with torch.no_grad():
        out = merged.generate(ids, max_new_tokens=60, do_sample=True, temperature=0.7, top_p=0.9, repetition_penalty=1.1, pad_token_id=tokenizer.pad_token_id)
    text = tokenizer.decode(out[0][ids.shape[1]:], skip_special_tokens=True).strip()
    print(f"{number:>2}. [{mood}/{intent}] {situation}\n    -> {text}\n")
""")

md(r"""
**Your decision:** are the 12 quotes good enough that you would be happy for a friend to receive them? If yes, continue. If no, stop here.
""")

md(r"""
## Step 6. Convert to the browser format (ONNX)

The browser cannot read the normal model files, so we convert them to **ONNX**, then shrink the model:

- `model_quantized.onnx` (8-bit, called `q8` in the app config): works on every device.
- `model_q4.onnx` (4-bit, called `q4`): smaller, for phones and laptops with WebGPU.

**Honest warning:** this is the step most likely to need small fixes, because the export and quantization tools change names and options between versions. If a cell fails, read the red error text: it usually names a missing option or a file with a different name. The app expects this layout in your repo: `config.json`, `generation_config.json`, `tokenizer.json`, `tokenizer_config.json` at the top, and the model files inside an `onnx/` folder.
""")
code(r"""
!optimum-cli export onnx --model merged --task text-generation-with-past onnx_export
!ls -la onnx_export
""")
code(r"""
import os, shutil, glob
from onnxruntime.quantization import quantize_dynamic, QuantType

# The exporter may call the main file model.onnx or decoder_model_merged.onnx: use the biggest .onnx file.
candidates = sorted(glob.glob("onnx_export/*.onnx"), key=os.path.getsize, reverse=True)
assert candidates, "No .onnx file was produced: read the red error above in the export cell."
source = candidates[0]
print("converting:", source, f"({os.path.getsize(source) / 1e6:.0f} MB)")

shutil.rmtree("repo", ignore_errors=True)
os.makedirs("repo/onnx")

# 8-bit version (the app calls this dtype "q8")
quantize_dynamic(model_input=source, model_output="repo/onnx/model_quantized.onnx", weight_type=QuantType.QInt8, use_external_data_format=False)
print("q8 done:", f"{os.path.getsize('repo/onnx/model_quantized.onnx') / 1e6:.0f} MB")
""")
code(r"""
# 4-bit version (the app calls this dtype "q4"). If this cell fails, you can still use the 8-bit file alone:
# keep going, and set both dtypes to 'q8' in the app config (the runbook explains).
import onnx
try:
    from onnxruntime.quantization.matmul_nbits_quantizer import MatMulNBitsQuantizer
    try:
        from onnxruntime.quantization.matmul_nbits_quantizer import DefaultWeightOnlyQuantConfig
        algo = DefaultWeightOnlyQuantConfig(block_size=32, is_symmetric=True, bits=4)
        quantizer = MatMulNBitsQuantizer(onnx.load(source), algo_config=algo)
    except ImportError:
        quantizer = MatMulNBitsQuantizer(onnx.load(source), block_size=32, is_symmetric=True, bits=4)
    quantizer.process()
    quantizer.model.save_model_to_file("repo/onnx/model_q4.onnx", True)
    print("q4 done:", f"{os.path.getsize('repo/onnx/model_q4.onnx') / 1e6:.0f} MB")
except Exception as error:
    print("4-bit step did not work here (this is OK, use the 8-bit file only):", repr(error))

# Small text files the browser needs next to the model.
for name in ("config.json", "generation_config.json", "tokenizer.json", "tokenizer_config.json", "vocab.json", "merges.txt", "special_tokens_map.json", "added_tokens.json", "chat_template.jinja"):
    for folder in ("onnx_export", "merged"):
        path = os.path.join(folder, name)
        if os.path.exists(path):
            shutil.copy(path, os.path.join("repo", name))
            break
!ls -laR repo
""")

md(r"""
## Step 7. Check that the converted model still writes sensible text

This runs the *8-bit ONNX file* once on your computer's Colab machine, to catch a broken conversion before you upload it. Compare with Step 5: it should sound about the same. Small differences are normal.
""")
code(r"""
from optimum.onnxruntime import ORTModelForCausalLM
import shutil, os, glob
# ORTModelForCausalLM wants the standard file names, so make a throw-away copy of the 8-bit model.
shutil.rmtree("check", ignore_errors=True)
shutil.copytree("onnx_export", "check")
for old in glob.glob("check/*.onnx") + glob.glob("check/*.onnx_data"):
    os.remove(old)
shutil.copy("repo/onnx/model_quantized.onnx", "check/model.onnx")
try:
    ort_model = ORTModelForCausalLM.from_pretrained("check", file_name="model.onnx", use_cache=False)
    user = 'Mood: anxious\nIntent: comfort\nThey wrote: "I have an interview tomorrow and I cannot stop thinking about it."'
    messages = [{"role": "system", "content": SYSTEM_PROMPT}, {"role": "user", "content": user}]
    ids = tokenizer(tokenizer.apply_chat_template(messages, add_generation_prompt=True, tokenize=False), return_tensors="pt").input_ids
    out = ort_model.generate(ids, max_new_tokens=60, do_sample=True, temperature=0.7, top_p=0.9)
    print(tokenizer.decode(out[0][ids.shape[1]:], skip_special_tokens=True).strip())
except Exception as error:
    print("Could not run this check (the file layout differs on this version):", repr(error))
    print("That does not by itself mean the conversion is bad. The eval script on your computer is the real test.")
""")

md(r"""
## Step 8. Log in to Hugging Face and upload to your own repo

You need a free account at huggingface.co. Create an access token with **Write** permission (Settings -> Access Tokens). Run the cell and paste the token into the box that appears. **Never paste the token anywhere else, never type it into a cell, never share it.** This notebook does not print or save it. When you are done you can delete the token on the Hugging Face website.

The repo is created as **private** first. The app downloads models without logging in, so it can only use a **public** repo: you make it public yourself in step 9, after you are happy with it.
""")
code(r"""
from huggingface_hub import notebook_login
notebook_login()
""")
code(r'''
from huggingface_hub import HfApi, create_repo, upload_folder

api = HfApi()
username = api.whoami()["name"]
REPO_ID = f"{username}/scriber-quote-0.5b-onnx"

CARD = """---
license: apache-2.0
base_model: Qwen/Qwen2.5-0.5B-Instruct
library_name: transformers.js
pipeline_tag: text-generation
tags:
  - onnx
  - quotes
  - lora
  - scriber
---

# scriber-quote-0.5b-onnx

A small model that writes **one short, kind, original quote** (2 to 3 sentences, speaking to "you") for a mood and a few words from the person. It is used by the Scriber app, where it runs **on the person's own device** after a one-time download.

## How it was made
- Base model: [Qwen/Qwen2.5-0.5B-Instruct](https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct), **Apache-2.0** licence.
- Fine-tuned with LoRA (rank 16, 3 epochs, learning rate 2e-4) on **406 original, hand-reviewed Scriber quotes** plus invented example situations. No real user messages were used.
- Converted to ONNX for transformers.js; weights quantized to 8-bit (`q8`) and 4-bit (`q4`).

## Intended use
Short, warm quotes for everyday moods (calm, anxious, unmotivated, grateful, heartbroken, hopeful, angry, lonely, proud, overwhelmed).

## Limits
- With about 400 training quotes this is a **style adaptation**, not a general model. It can still write odd, repetitive or copied sentences. Scriber checks every output with strict rules and falls back to a built-in writer when a result is not good enough.
- It cannot judge whether a sentence really fits a person's situation.
- **Not medical, legal or religious advice.** It is not a counsellor and must not be used for crisis situations: the app checks for those first and shows a care message instead of calling this model.
"""
with open("repo/README.md", "w", encoding="utf8") as handle:
    handle.write(CARD)

create_repo(REPO_ID, private=True, exist_ok=True)
upload_folder(repo_id=REPO_ID, folder_path="repo", commit_message="Scriber quote model (LoRA fine-tune of Qwen2.5-0.5B-Instruct), ONNX q8 and q4")
print("Uploaded (private) to:", f"https://huggingface.co/{REPO_ID}")
print("Your repo id is:", REPO_ID)
''')

md(r"""
## Step 9. What to do next (on your computer, not here)

1. On huggingface.co open your new repo, check the files are there (`onnx/model_quantized.onnx`, `onnx/model_q4.onnx`, `config.json`, `tokenizer.json`, ...). Under **Settings** make it **Public** when you are ready (the app downloads it without a login).
2. Test it with the project's gate: `MODEL_REPO=<your repo id> DTYPE=q8 PROMPT_STYLE=finetuned npx tsx scripts/eval-local-llm.ts`. It must print **VERDICT: PASS**, and then **you read the outputs**.
3. Only then follow `docs/own-model-finetune.md` to put the repo id in the app's `LOCAL_MODEL` and switch the feature on.

If the validation loss *rose* in Step 3: train again with `num_train_epochs=2` (edit the Step 3 cell). If the samples were all copies of your quotes: train for fewer epochs. If the 4-bit step failed: use the 8-bit file only.
""")


def build():
    cells = []
    for index, (kind, text) in enumerate(CELLS):
        lines = text.split("\n")
        source = [line + "\n" for line in lines[:-1]] + [lines[-1]]
        cell = {"cell_type": kind, "metadata": {"id": f"cell{index:02d}"}, "source": source}
        if kind == CODE:
            cell["execution_count"] = None
            cell["outputs"] = []
        cells.append(cell)
    return {
        "cells": cells,
        "metadata": {
            "colab": {"provenance": [], "gpuType": "T4"},
            "kernelspec": {"display_name": "Python 3", "name": "python3"},
            "language_info": {"name": "python"},
            "accelerator": "GPU",
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }


if __name__ == "__main__":
    target = Path(__file__).resolve().parent.parent / "docs" / "own-model-colab.ipynb"
    target.write_text(json.dumps(build(), indent=1, ensure_ascii=False) + "\n", encoding="utf8")
    print("wrote", target, "with", len(CELLS), "cells")
