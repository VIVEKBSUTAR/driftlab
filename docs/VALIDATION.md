# Verification and measured pilot results

Verified locally on 15 November 2026. This record distinguishes working software, synthetic calibration, and a small real-model pilot.

## Software verification

- All **52 Python tests passed** locally, including the optional embedding test. Core tests cover statistics, ordered decisions, validation, failure persistence, datasets, adapters, metrics, CLI, API, and saved evidence.
- TypeScript checking and the Vite production build pass.
- The release builder produces a wheel with dashboard assets and a complete source archive.
- `scripts/verify_release.py` installs the wheel into an isolated target outside the checkout and verifies actual installed imports, packaged dashboard/JavaScript routes, 320 synthetic generations, and saved high-risk-regression evidence. Dependencies are reused from the verified environment; this is not an independent fresh dependency-resolution test.
- Browser verification exercised the empty workspace, persisted synthetic walkthrough, numerical evidence expansion, studio submission, recorded-output inspection, and a 390px layout with no document-wide horizontal overflow.
- GitHub Actions defines the core test and release checks. Remote CI execution is separate from these local observations.

## Real local-model pilot

Environment: Apple M4; macOS arm64; Python 3.14.8; Ollama 0.40.16. Models: Qwen2.5 0.5B and SmolLM2 360M, with full installed model digests retained in the run manifests. Dataset preparation, attribution, hashes, split selection, and exact sample indices are recorded beside the prepared files; see [MODELS_AND_DATA.md](MODELS_AND_DATA.md).

Each dataset used 30 distinct prompts and five repeats. Qwen baseline seed 42, independent Qwen control seed 1042, SmolLM2 candidate seed 2042. Temperature 0.7; 128 maximum generated tokens; `answer_match`; medium-risk policy. All six runs completed, producing **900 real generations** and four saved comparisons. Raw files, SQLite evidence, and full exported JSON/Markdown stay in local artifact directories rather than Git.

| Dataset | Condition | Baseline answer agreement | Candidate answer agreement | Candidate − baseline | 95% interval | Adjusted p | Verdict |
| --- | --- | ---: | ---: | ---: | --- | ---: | --- |
| GSM8K | Qwen independent-seed control | 0.027 | 0.047 | +0.020 | [−0.013, +0.067] | 0.5037 | Insufficient evidence |
| GSM8K | Qwen → SmolLM2 | 0.027 | 0.027 | +0.000 | [−0.020, +0.040] | 1.0000 | No meaningful drift under this policy |
| BoolQ | Qwen independent-seed control | 0.613 | 0.647 | +0.033 | [−0.060, +0.131] | 0.4263 | Insufficient evidence |
| BoolQ | Qwen → SmolLM2 | 0.613 | 0.567 | −0.047 | [−0.233, +0.133] | 0.3893 | Insufficient evidence |

The procedure uses the same scoring and decision pipeline for both families and datasets. It does not force a drift verdict when data are inconclusive. Holm correction is applied within each saved comparison; the exploratory comparisons across the entire study are not jointly corrected.

## Interpretation

The low math accuracy is a material finding about this configuration. Both models are small, the token cap can truncate mathematical explanations, and extracted-answer agreement does not evaluate reasoning correctness. Equal low accuracy does not mean the models are useful for the task. The equivalence verdict is limited to the selected metric, prompts, and ±0.05 practical margin.

The same-model controls did not produce significant drift, but two controls are insufficient to estimate a reliable false positive rate. Broad intervals on BoolQ show why stronger conclusions would require more independent prompts or a better-powered design. Cross-family comparisons do not isolate an update mechanism; within-family version or quantization changes are a suitable next experiment.

Risk policy values are illustrative rather than empirically established domain safety thresholds. The synthetic stable/regression experiment separately verifies high-risk-regression detection under an injected effect; synthetic evidence must not be presented as a real-model quality result.

## Reproduce and export

```bash
venv/bin/python scripts/prepare_benchmarks.py
ollama pull qwen2.5:0.5b
ollama pull smollm2:360m
venv/bin/python examples/local_model_study.py \
  --models qwen2.5:0.5b smollm2:360m \
  --datasets data/benchmarks/gsm8k.jsonl data/benchmarks/boolq.jsonl \
  --workspace . --repeats 5
venv/bin/python scripts/export_study_report.py data/study/STUDY_FILE.json
```

The current workspace's study summary is `data/study/study-20261115T161203Z.json`, with its review report exported to `dist/study-report.md`. Seeds and files aid reproducibility, but inference can still vary with model/runtime/hardware revisions.

## Version 0.2 engineering verification — 16 November 2026

The current production-oriented release passed **73 Python tests**, including the cached optional embedding test, and **8 frontend tests** locally. Ruff, TypeScript/Vite, the installed-wheel workflow and bundled-asset checks passed. The core Python lock and npm dependency tree had no known advisories at the time of the audit; optional embedding dependencies are outside the minimal runtime audit.

A disposable copy of the v0.1 workspace upgraded successfully, retaining **10 runs, 1,540 observations and 5 comparisons**. These totals include synthetic functional runs and are not the size of the real-model study. The upgraded local API/dashboard was checked in a browser, including version, actual counts and recorded real-model output inspection. The original workspace was backed up before migration.

The release adds tests for authenticated sessions/bearer access, host/origin and body limits, queue admission, restart/resume without duplicated generations, cancellation, one-worker ownership, backup/restore corruption handling, schema compatibility, policy snapshots, provenance and mid-run model identity changes. Local Docker verification requires a running daemon; this computer has the client but no running daemon, so container build/execution and restart checks run in GitHub Actions. Remote results should be read from the workflow for the reviewed commit.

Historical pilot results above belong to v0.1 (source revision `e630017fd32a487384d435e0d7448a6df9a92a6b`). Version 0.2 records a new generation seed scheme. The commands above reproduce the experimental design under the current implementation; use the historical source and recorded model/runtime state when reproducing that specific table. Engineering verification does not establish domain safety, general model equivalence or a guarantee of error-free operation.

GitHub [verification run 43798719399](https://github.com/VIVEKBSUTAR/driftlab/actions/runs/43798719399) passed all six jobs for commit `8b3fb12`: Python 3.11/3.13/3.14, frontend, installed package/audit, and container. The container check exercised nonroot/read-only deployment, authentication, 320 synthetic generations, comparison, dashboard delivery and persisted counts after restart. This is a functional deployment check, not a load test or validation of an operator's TLS/domain configuration.

An additional v0.2 authenticated HTTPS-session API smoke check used the actual local `qwen2.5:0.5b` backend in an isolated temporary workspace: one queued run, three prompts × two repeats, successful raw artifact download, and recorded finish reasons/token counts. It passed. This checks integration and provenance rather than model quality or statistical power; it does not add a new benchmark study.

## Version 0.2.1 production/package review — 1 December 2026

Fresh local checks passed: **86 Python tests** (including the cached optional embedding test), **11 frontend tests**, Ruff lint/format, Bandit medium/high scan, TypeScript/Vite build, strict Twine metadata/rendering checks, release checksum/source-wheel/UI validation and installed-wheel execution. The sdist rebuilt identical Python package/dashboard files outside the checkout without Node or editable imports. Fresh core Python and npm audits reported no known advisories; optional embedding dependencies are not included in that core audit.

New failure-boundary tests cover concurrent/restarted idempotent admission and conflicting keys, persisted comparison replay, bounded run-list SQL queries, actual rejection log status, incomplete inference responses, redirect-safe health probes, artifact substitution/commit/tag/stale-file/dirty-build rejection, frontend render recovery, request header preservation and cancellation. These are functional/security regression checks, not a peak/soak load test.

The expanded CI configuration adds redacted full-history Gitleaks and critical image vulnerability checks. Their remote execution must be observed for the reviewed commit; configuration alone is not a passing result. The owner still must configure protected environments/main/version tags and PyPI/TestPyPI trust. No registry upload was performed. The full checklist and remaining infrastructure/organizational work are recorded in `PRODUCTION_REVIEW.md`; publishing steps are in `PUBLISHING.md`.


## Public PyPI release verification — 1 December 2026

[Publication workflow 46609877798](https://github.com/VIVEKBSUTAR/driftlab/actions/runs/46609877798) succeeded for [driftlab 0.2.1](https://pypi.org/project/driftlab/0.2.1/). The registry wheel and source hashes match the exact approved CI artifacts for tag v0.2.1/source commit 94558b5a7425bbada56a9f6b21b672d4e1f7d78c. No TestPyPI upload was performed.

A new Python 3.14 virtual environment installed the public package and resolved dependencies from PyPI without cache or editable source. pip check and the version CLI passed. The installed SDK executed 320 synthetic generations and saved a high-risk-regression comparison. A temporary real localhost server then verified API/worker readiness, 2 runs/320 observations in SQLite, and bundled dashboard HTML/JavaScript delivery. It was stopped after verification. These checks confirm this public installation path; they do not replace the real-model study or constitute a production load/TLS audit.


## Integrated remediation verification

The integration of Arjun4590/driftlab-remidiation through efdd3b7 preserves our filelock 4.4.2 security fix and adds schema-4 comparison jobs, portable recovery, independent task/role seed streams, conservative equivalence checks, and the themed dashboard. Local checks passed 90 Python tests (one optional embedding test skipped), 14 frontend tests, TypeScript/Vite, Ruff and Bandit. Current runtime and frontend audits found no known advisories. Browser verification recorded 320 synthetic generations and a queued comparison in a disposable workspace; this adds no real-model benchmark evidence.

The historical pilot table above remains a record of the historical implementation. New comparisons apply an additional bounded prompt interval for equivalence and reject mixed real/synthetic evidence. A former within-margin result is not automatically validated under the new decision method. Back up existing workspaces before opening them with schema 4; the original research database was not migrated during integration. Published PyPI 0.2.1 remains the earlier release.


## PyPI 0.3.0 publication completed

The authorized protected publication run 48846438424 succeeded for source 04b172ef1d3a7087525164dc158d606b50555863/tag v0.3.0, promoting artifact 16557125865 from successful seven-job CI run 48846132594 without rebuilding. Both public PyPI distribution hashes exactly match the reviewed wheel and source archive. Existing 0.2.1 files and tags remain intact.

A fresh Python 3.14 virtual environment outside the checkout ran unpinned pip install driftlab against public PyPI with no cache and selected 0.3.0. pip check and driftlab version passed. The installed SDK produced 320 synthetic generations; the installed localhost API served its bundled dashboard/theme code/font, exposed stored evidence, and completed a durable comparison job with a saved high-risk-regression result and bounded-equivalence details. The temporary server was stopped. This is functional release verification, not a new model-quality study or an operator deployment/load audit.
