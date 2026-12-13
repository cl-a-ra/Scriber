"""
This script has been replaced by a notebook: use docs/own-model-colab.ipynb instead.

STATUS: NOT RUN. Neither this file nor the notebook has been executed by the Scriber team; nothing has been trained.

Why a notebook: it does the whole job in one place (fine-tune, merge, print 12 samples for a human to read,
convert to ONNX, upload to your own Hugging Face repo) and explains each step in plain words. Its cells are
generated from scripts/make_colab_notebook.py, so edit that file (not the .ipynb by hand) and re-run it.

Settings the notebook uses (kept here as a note so the two never disagree):
  base model   Qwen/Qwen2.5-0.5B-Instruct (Apache-2.0)
  LoRA         r=16, alpha=32, dropout=0.05, all linear layers
  training     3 epochs, learning rate 2e-4, cosine schedule, max length 256 tokens, fp16 (bf16 if the GPU supports it)
  data         exports/train.jsonl and exports/val.jsonl from `npm run export:finetune`

Read docs/own-model-finetune.md for the click-by-click runbook.
"""
raise SystemExit(__doc__)
