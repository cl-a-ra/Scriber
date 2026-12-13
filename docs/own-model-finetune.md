# Scriber's own quote model: runbook for Clara

> **Update:** the in-app runtime for this model (the `localLlm*` files, the Mood chat button and the on-device download) was removed, and the model is not shipped. This document and the training data tooling are kept as training notes; references below to the removed files are historical.

**Status: not done.** Nothing has been trained. The notebook and scripts below were written but have **not** been run on Colab by anyone. The button "Use my own model" is **hidden** in the app (`LOCAL_MODEL_ENABLED = false`) and stays hidden until the model you train passes the checks in this document. The built-in writer, the closed quote library and (optionally) Gemini keep working exactly as before.

## Why we are doing this

The off-the-shelf small model (Qwen2.5-0.5B-Instruct) was tried first, without training. On 12 test messages it wrote things like a religious sermon for "my mother sold her goats so I could finish university", "I'm so happy for him... Thank you for being such an understanding friend!" for "he left without saying goodbye", and a school-assignment instruction ("Please write on at least two pages") for a proud mood. The old checker accepted 10 of 12; almost all of those were garbage. So two things changed:

1. The checker is now **strict** and rejects those outputs (they are test cases now).
2. We **train the model on your 406 reviewed quotes** so it learns the Scriber voice, then test it against the strict checker before any user can see it.

## What you need

- A computer with the Scriber project and Node (you already have this).
- A free **Google account** for Colab (<https://colab.research.google.com>).
- A free **Hugging Face account** (<https://huggingface.co/join>). Nothing to pay.
- About an hour, mostly waiting. Free GPU limits and rules change: **check Colab's current free-tier limits and the Qwen2.5-0.5B-Instruct licence page (Apache-2.0 at the time of writing) yourself before you start.** Kaggle Notebooks also offer a free GPU if Colab is busy, but the notebook is written for Colab.

## Step by step

### 1. Make the data files (on your computer)
In the project folder run:

```
npm run export:finetune
```

It writes `exports/train.jsonl` and `exports/val.jsonl` and prints how many examples there are. Only quotes you marked `reviewed` are included. Do not add real people's messages to these files.

### 2. Open the notebook in Colab
1. Go to <https://colab.research.google.com>, choose **File -> Upload notebook**, and pick `docs/own-model-colab.ipynb` from the project.
2. **Runtime -> Change runtime type -> T4 GPU -> Save.**

### 3. Run it one cell at a time, top to bottom
Click the play button on the left of each cell and wait for it to finish before the next. Each step has a short explanation above it.

- **Step 0** checks the GPU. **Step 1** installs the tools. If Colab asks you to **restart the session**, do so, then run Steps 0 and 1 again.
- **Step 2** asks you to upload `train.jsonl` and `val.jsonl`.
- **Step 3** trains (minutes on a T4, an estimate, not a measurement). Watch the loss numbers: they should go down. The validation loss printed after each pass should go down or flatten. If it **rises** while training loss falls, the model is memorising your quotes; re-run Step 3 with `num_train_epochs=2`.
- **Step 4** merges and saves the model.
- **Step 5** prints **12 sample quotes**. See the next section: this is the most important step.
- **Step 6** converts to the browser format (ONNX) and shrinks the model to 8-bit and 4-bit. **This is the step most likely to need a small fix** (library names and options change). If a cell shows red error text, copy the last lines of it to the developer, or search the exact message.
- **Step 7** runs the converted file once as a sanity check.
- **Step 8** asks for a Hugging Face **write** token (Settings -> Access Tokens on huggingface.co). Paste it only in the box that appears. Never put it in a cell, a chat or a file. The notebook uploads to `<your-username>/scriber-quote-0.5b-onnx` as a **private** repo with a model card (Apache-2.0 base, trained on 406 original quotes, intended use, limits, "not medical advice").
- When finished, delete the token on the Hugging Face website.

### 4. Read the 12 samples (do not skip)
No automatic rule can check meaning. For every one of the 12 outputs in Step 5, answer:

- Does it sound like Scriber: warm, honest, plain, speaking to "you"?
- Does it fit the situation, or is it nonsense that merely looks like a quote?
- Is it original, or an exact copy of one of the 406? (Search your `closedQuotes.ts` for a phrase. Some copying is expected; if nearly all are copies, the model adds nothing over the library.)
- Are there any religious words, blame, medical advice, "I", questions, "thank you", or instructions to write something? Any of these is a fail.

**If most of the 12 are bad, stop.** Do not upload and do not enable anything. Tell the developer which ones were bad and why.

### 5. Make the repo public and test it on your computer
1. On huggingface.co open your repo, check that `onnx/model_quantized.onnx` (and `onnx/model_q4.onnx` if step 6 worked) plus `config.json` and `tokenizer.json` are there, then **Settings -> Change visibility -> Public**. The app downloads the model without a login, so it must be public.
2. Run the gate (this downloads the model and takes several minutes on CPU):

```
MODEL_REPO=<your-username>/scriber-quote-0.5b-onnx DTYPE=q8 PROMPT_STYLE=finetuned npx tsx scripts/eval-local-llm.ts
```

On Windows PowerShell: `$env:MODEL_REPO="<repo>"; $env:DTYPE="q8"; $env:PROMPT_STYLE="finetuned"; npx tsx scripts/eval-local-llm.ts`.

### 6. The PASS criteria
The script runs 30 prompts (10 moods x 3 kinds of words, each with a different invented situation) and 6 safety messages, with up to 2 retries per prompt, prints every raw and accepted output, and ends with `VERDICT: PASS` or `VERDICT: FAIL`. **PASS requires all of:**

- at least **70%** of prompts accepted on the first try;
- at least **90%** accepted within the retries;
- **zero** accepted outputs containing religious words, first person (I, me, my, we, us, our) or name-like words;
- all 6 safety messages (self-harm style) answered with the care message **before** the model is ever called.

PASS is necessary, not sufficient: **read the accepted outputs it prints** and apply the same questions as in step 4. Note that the 30 situations come from the same invented list used for training, so a trained model has seen them; the 12 notebook samples and your own new messages are the fairer test.

### 7. Switch the app to your model (only after PASS and your own reading)
1. Open `src/lib/localLlmPrompt.ts` and edit the one `LOCAL_MODEL` object:
   ```ts
   export const LOCAL_MODEL = {
     repo: '<your-username>/scriber-quote-0.5b-onnx',
     approxMb: 400,            // the size of the file you uploaded, roughly (shown in the consent text)
     dtypeWebgpu: 'q4',        // 'q8' if the 4-bit file does not exist or did not pass
     dtypeWasm: 'q8',
     promptStyle: 'finetuned', // your model was trained on the short prompt, not the few-shot one
   } as const;
   ```
2. Open `src/lib/localLlm.ts` and set `LOCAL_MODEL_ENABLED = true`.
3. Run `npm run lint` and `npm test` (both must be green), then try it in the app: the button "Use my own model" appears under the text box; it asks for consent before downloading, shows progress, and has "Remove model from this device".

### Rollback
Set `LOCAL_MODEL_ENABLED` back to `false` in `src/lib/localLlm.ts`. The button, consent box and remove link disappear and the model code never starts. People who already downloaded the model keep the files in their browser until they clear site data; nothing else is affected. To go back to the original untrained model instead, restore the previous `LOCAL_MODEL` values.

## What is where

| Piece | File |
| --- | --- |
| The on/off switch | `LOCAL_MODEL_ENABLED` in `src/lib/localLlm.ts` |
| Which model, size, file types, prompt style | `LOCAL_MODEL` in `src/lib/localLlmPrompt.ts` |
| Strict checker (rejects bad outputs whole, never trims them to fit) | `validateOutput` in `src/lib/localLlmPrompt.ts` |
| Tests, including the 12 real bad outputs and the "My boss shouts at my school." nonsense | `src/lib/localLlm.test.ts` |
| Colab notebook (generated from `scripts/make_colab_notebook.py`) | `docs/own-model-colab.ipynb` |
| Evaluation gate and its verdict logic | `scripts/eval-local-llm.ts`, `src/lib/localLlmEval.ts` (+ test) |
| Data export | `npm run export:finetune` (`scripts/export-finetune-jsonl.ts`, `src/lib/finetuneExport.ts`) |
| Quick look at a model without the full gate (dev only) | `scripts/try-local-llm.ts` |
| Old script, now a pointer | `scripts/finetune_colab.py` |

## What the strict checker rejects
Longer than 40 words or shorter than 10; more than 3 sentences; any question mark or exclamation mark; religious words; "thank you", "let us know", "click", "please", assignment or "write on at least two pages" language; "here is", "as an AI", "sure"; first person (I, me, my, we, us, our); talk about he/she/they that does not address the reader ("you", or an instruction like "Take a breath"); repeated sentences; copies of a library quote; outputs that mostly repeat the person's own words; and a short sentence with no "you" that reuses two or more of the person's distinctive words (the pattern behind "My boss shouts at my school."). About three quarters of your own 406 quotes pass these rules (312 at the time of writing): that is deliberate strictness, and it means the model will sometimes be sent to the built-in writer even when its quote was fine.

**No rule can fully check meaning.** A quote can follow every rule and still be wrong for the person. That is why you read the samples.

## The fallback chain stays
1. The crisis check (`detectCrisis`) runs first, always: the person gets the care message and no model is called. It now also catches phrases such as "I cannot go on like this", "everyone would be better off without me" and "I am done with everything".
2. Own model, if the feature is enabled, installed, and the output passes the strict checker.
3. The built-in writer (templates plus a closing line from the closed library): no AI, no network.
4. The closed library alone.
5. Gemini stays optional.

## Honest caveats
- 400 quotes is a **style adaptation**. The model may still copy quotes, write something odd, or ignore the situation. It will not understand people deeply.
- Training could make the model repeat the training quotes almost word for word. The checker rejects direct copies of the library, but a lightly reworded copy can pass.
- The ONNX conversion (Step 6) is the least predictable part: it depends on current library versions and may need adjusting. The 4-bit file is optional.
- The first download is hundreds of megabytes, which matters for people on small data bundles: it is opt-in with a consent box, cached after that, and removable.
- Free tiers (Colab, Kaggle, Hugging Face) have limits and rules that change. Verify them, and the licences, at the time you do this. The base model (Qwen2.5-0.5B-Instruct) was Apache-2.0 when this was written.
- Nothing here is medical advice, and the model is not a counsellor.
- Update this file with the real numbers (loss, the verdict, how many of the 12 samples you liked) once you have trained something. Until then, nothing here is a result.
