# Laptop LLM Bench

**How fast do local AI models really run on laptops and built-in graphics?**

Most AI speed charts only cover big desktop graphics cards. This is a community table
for everything else: laptops, mini PCs, handhelds, integrated GPUs (AMD Radeon 680M/780M/Vega,
Intel Iris Xe/Arc, Apple M-series) and plain CPUs. Every row is a real
[`llama-bench`](https://github.com/ggml-org/llama.cpp/tree/master/tools/llama-bench) run
submitted by the person who owns the machine.

**[Browse the table](https://accountdne.github.io/laptop-llm-bench/)** · **[Add your result](CONTRIBUTING.md)**

## What the numbers mean

| Column | Plain meaning |
| --- | --- |
| **tg128** (writing speed) | How fast the model types out an answer, in tokens per second. About 5+ feels readable, 15+ feels quick. |
| **pp512** (reading speed) | How fast it reads your prompt before answering. Matters for long documents and chats. |

Everyone runs the **same model and settings** (Llama 2 7B, Q4_0, the same one used by the
[llama.cpp Vulkan scoreboard](https://github.com/ggml-org/llama.cpp/discussions/10879)), so rows are
directly comparable. Results for other models are welcome too; the table lets you filter by model.

On integrated graphics, **memory speed and channel count matter as much as the chip**, so every row
records RAM type, speed and channels.

## Add your machine (about 15 minutes)

1. Download llama.cpp and the test model.
2. Run one command.
3. Paste the output into the [helper on the site](https://accountdne.github.io/laptop-llm-bench/#add),
   which turns it into a ready-made row, then propose the change on GitHub.

Full step-by-step guide, including for people who have never used GitHub: **[CONTRIBUTING.md](CONTRIBUTING.md)**.

## Files

| Path | What it is |
| --- | --- |
| `data/results.csv` | All results. One row per machine + backend + flash-attention setting. |
| `index.html`, `app.js`, `style.css` | The table website (GitHub Pages). |
| `lib/` | Shared code: CSV reading, row checks, llama-bench output parser. |
| `scripts/check.mjs` | Checks every row. Runs automatically on each pull request. |
| `scripts/serve.mjs` | Preview the site on your own computer: `node scripts/serve.mjs`. |

## License

Code: [MIT](LICENSE). Data in `data/`: [CC0](data/LICENSE) — free for anyone to use for anything.
