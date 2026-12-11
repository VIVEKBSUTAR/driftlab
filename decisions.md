# DriftLab architecture and decisions

Last reviewed: 1 December 2026. This document describes version 0.2.1. Update it alongside changes to architecture, behavior, metrics, storage, dependencies or workflows.

## Purpose and supported scope

DriftLab compares baseline and candidate model behavior on identical application tasks. It records repeated generations, scores outputs and reports statistical evidence against practical risk policies. A recommendation informs human review; the tool does not approve or block a deployment itself.

The supported operational unit is one shared, authenticated workspace on one host, local disk and SQLite, one API process and one worker. This is not a multi-tenant SaaS, distributed job system, general code sandbox or high-availability database. API users share full workspace privileges. SDK/CLI and custom adapters are trusted local interfaces.

## Stack and code ownership

| Layer | Choice |
| --- | --- |
| Runtime | Python 3.11–3.14; React 18 and TypeScript |
| Service | `client.DriftLab`, shared by SDK, CLI and HTTP |
| HTTP | FastAPI/Pydantic 2/Uvicorn, explicit app factory/lifespan |
| Inference | Local Ollama over Requests; custom Python adapters; explicit synthetic adapter |
| Analysis | NumPy, SciPy, statsmodels; pure numerical functions in `stats/core.py` |
| State | SQLAlchemy 2, SQLite WAL/FULL synchronous, foreign keys and busy timeout |
| Evidence | Raw JSONL, scored sidecars, atomic task/config manifests, SQLite observation/aggregate/comparison rows |
| Jobs | SQLite job payloads/status, local file locks and one worker thread |
| UI | React, Vite 8, Tailwind 3, lucide icons, SVG/CSS charts |
| Verification | pytest, Ruff, Vitest/Testing Library, TypeScript build, wheel/container smoke checks |
| Release | setuptools wheel/sdist with compiled dashboard; nonroot Docker image and optional Caddy TLS proxy |

`config/settings.py` owns operator settings; `config/schemas.py` generation settings; `datasets/loader.py` validates tasks; `adapters/` owns inference identity/generation; `runner/` records and scores; `store/` handles persistence/upgrades; `client.py` manages run and comparison lifecycles; `jobs.py` owns queued recovery/cancellation. `api/main.py` is transport and admission control; `api/security.py` handles HTTP guards; `maintenance.py` manages backup/restore. The frontend's mounted views are composed in `App.tsx`; unused prototypes with sample data were removed.

## HTTP and security boundary

Infrastructure is selected by the operator at startup. Requests cannot supply a database URL, artifact path, arbitrary inference endpoint or server policy file. Local mode without a key allows only loopback clients; the CLI refuses non-loopback binding without server mode. Server mode requires a 32–256-character key and secure cookies, explicit hosts/origins and an HTTPS reverse proxy.

Bearer keys and HMAC-signed, expiring session cookies grant shared workspace access. Browser keys remain transient React state and are cleared after login, never browser storage. Cookies are HttpOnly/SameSite=Strict and secure in server mode. Key rotation invalidates all sessions; logout clears the current cookie but is not server-side token revocation. No individual account/RBAC system is claimed.

Middleware validates hosts, origins and JSON content types, bounds content-length and streamed request bodies, supplies request IDs/CSP/security headers, and limits login/API requests in bounded process-local windows. The API limits tasks, observations, token budget, queued jobs and resampling; a semaphore allows one comparison at a time. Requests from a reverse proxy can share its IP-based rate bucket unless the operator safely configures trusted forwarding. Static assets and liveness are public; evidence and OpenAPI are protected. Logs omit bodies, query strings, keys and cookies; operator-only stack traces can still contain backend diagnostics.

The API never silently falls back to sample data. Discovery errors are reported. Swagger/Redoc are disabled to avoid external CDN requirements and CSP exceptions; `/openapi.json` is the contract, exported to `docs/openapi.json` and checked by CI. Typed response models exclude internal artifact paths. Known run IDs and artifact kinds drive confined downloads. Lists use bounded limit/offset; observations have a default 200/max1000 page and total count.

## Run preparation and identity

Tasks require unique IDs, keys and prompt/system contexts; nonblank bounded prompt/reference text; valid risk tiers and structured output specifications. Reference metrics require references. The original 32-prompt functional suite exercises arithmetic/JSON handling, not benchmark coverage or safety. User datasets and prepared GSM8K/BoolQ samples share the validation pipeline.

A task ID derives from full scoring context, including system prompt, reference and output specification. Dataset hashes derive from sorted validated task records. Model identity includes full backend digest and metadata. Ollama names are canonicalized; missing digests fail preparation. Redirects are refused by the adapter. Model identity is verified at submission, worker claim and after execution; changed identity fails rather than combining provenance under a successful run.

Manifests record tasks, dataset hash, model identity, metrics, repeats, generation parameters, root seed and environment version. Schema 2 uses deterministic 63-bit NumPy SeedSequence seeds per task/repeat. Version 0.1 used different seed derivation; historical evidence is not relabeled or claimed exactly reproducible under v0.2. Synthetic stable/regression profiles use a per-generation generator, including after resume. Custom adapters retain their supplied identity; built-in `mock` is always labeled synthetic.

## Execution, durability and recovery

HTTP POST `/runs` returns 202 and a real queued run ID after run/job rows commit together. SDK/CLI runs are synchronous. Admission/worker/execution locks prevent competing local ownership. Inference does not hold a database transaction open. The runner records raw output immediately, then scores it; it records errors before failing. Raw evidence includes text, latency, seed, available token counts and finish reason. Scores must be finite. Failed output is not scored as a zero or promoted into a completed run.

The worker recovers interrupted running jobs into the queue, verifies model identity and reuses cached generations by run/task/repeat/seed. A partial trailing raw write is quarantined before truncation. Complete malformed records fail closed. Unique database indexes prevent duplicate observations, scores and aggregates; model/dataset digest indexes prevent duplicate identities. Cached outputs can be rescored on resume; sidecar duplication is avoided.

Cancellation and shutdown are cooperative between generations; outstanding backend requests may take their timeout to finish. Shutdown waits up to 130 seconds, and readiness fails if the worker dies. Failed backend jobs are not automatically retried. Worker state and raw evidence allow resumption after abrupt termination, but do not eliminate hardware loss or make arbitrary custom metrics interruptible. Disk capacity and evidence retention remain operator responsibilities.

Manifests use private temporary files, fsync and atomic replace; JSONL appends are flushed/fsynced. This improves crash behavior, not cryptographic integrity or a guarantee against every filesystem/power-loss failure. SQLite and artifacts together constitute evidence; copying only the database or reingesting only raw JSONL is not full recovery.

Schema upgrades are additive and versioned under a lock. Version 1 adds uniqueness constraints/job tables; version 2 adds optional generation provenance columns. Newer schemas are refused. Duplicate historical rows cause an explicit migration failure rather than deletion. Back up before upgrades; downgrade requires restoring a compatible backup.

## Comparisons and statistical meaning

Only completed runs with matching task/scoring content and full manifest metric/repeat coverage are compared. SQL queries load metric rows with deterministic ordering, avoiding per-observation score queries. Per-prompt mean candidate-minus-baseline effects get equal prompt weighting.

The interval is a BCa bootstrap across prompt differences, with explicit degenerate/constant fallbacks. The two-sided permutation test shuffles baseline/candidate labels within each prompt. Holm correction spans category × metric × risk hypotheses in that comparison. The default noise floor is the 95th percentile of absolute average differences from independent resamples of baseline repeats, conditional on the observed prompts. A finite nonnegative manual override is supported and recorded.

Rules are ordered: insufficient prompt/repeat count; high/critical harmful significant regression beyond margin; meaningful significant drift; significant low-impact change; interval entirely inside the equivalence margin; otherwise inconclusive. Significance also requires effect beyond the noise floor. Effective policy settings, resampling settings, seeds, raw/adjusted p-values, intervals, counts and noise source are preserved with evidence. Policy validation requires all four risk tiers. Defaults are illustrative, not application-specific safety thresholds.

Confidence levels follow each policy. The permutation resolution, prompt independence, dataset representativeness and grading quality constrain conclusions. Nonsignificance is not equivalence. `answer_match` uses explicit numeric/Boolean extraction (numeric final answer, preferring text after `####`; Boolean first yes/no/true/false token); it does not measure reasoning quality. JSON parsing rejects nonfinite pseudo-JSON. Optional sentence-transformers scoring requires separately provisioned dependencies and weights; its model revision is not currently fingerprinted, so pin/cache it externally for controlled studies.

## Frontend behavior

An access gate checks the actual session before loading protected data. Offline/API failures expose a retry/error state and no fake metrics. Session expiry returns to authentication. The same-origin API client has timeouts, credentials and request-ID error reporting. The synthetic walkthrough awaits queued completion before requesting comparison; failed/cancelled jobs stop the workflow.

The dashboard shows database-wide totals from `/workspace`, recent API-backed history, per-metric quality and latency, run inspection, comparison forest plots, studio task/model configuration, datasets, policies and methodology. Aggregate quality is the equal-weight mean of prompt means; unrelated metrics are not blended into one score. Latency is in milliseconds and synthetic latency is labeled. Graphs expose units, empty states, legends and accessible descriptions. Forest domains include interval, effect, noise and margin without clipping; confidence labels follow risk tiers.

Run detail identifies partial observation pages; UI exports say visible page and full raw/score links are available. API limit/offset supports full external pagination; the current dashboard shows a bounded recent history rather than a virtualized large-workspace explorer. Cancellation controls report actual backend outcomes. Token-limit finish reasons produce a warning. Sample-size previews come from current catalog policies, while final analysis always uses backend policy logic.

## Deployment, release and maintenance

Docker stages frontend compilation and wheel construction, then installs hash-pinned core dependencies into Python 3.13-slim. Runtime UID10001, read-only root, persistent workspace, dropped capabilities and resource bounds are supported by Compose. The optional proxy provides HTTPS. Environment/secret delivery, DNS, TLS, base-image updates, access controls, monitoring, retention, backend provisioning and capacity planning remain deployment responsibilities.

Backups acquire the execution lock, snapshot SQLite online and include artifacts, datasets/study files and effective policies. They normalize local artifact paths for relocation and reject external artifacts/symlinks. Restore rejects unsafe/archive-bomb paths, verifies checksums/size and database integrity, then renames into a new destination. Secrets, runtime dependencies and weights are excluded. Operators stop admission for operational snapshots and test restores in isolation. Checksums are not signatures.

`uv.lock` records Python resolutions, including optional extras; `requirements.lock` exports hash-pinned core runtime dependencies. npm has its own lockfile. Optional embeddings are excluded from minimal deployment/audit and require separate review. Frontend advisory fixes include Vite8/Vitest5 and transitive updates. Node engine ranges match jsdom: 22.22.2+, 24.15+ or 26.x. The frontend test suite covers real request/session/job-failure behavior. Python tests cover statistics, SDK/CLI/API, migration guards, security, queue recovery, cancellation and backup restore.

`scripts/build_release.py` stages bundled UI and builds wheel/sdist/checksums. The source archive includes source, docs, tests, deployment/workflow files and locks. `verify_release.py` installs the wheel outside the checkout and checks its assets and persisted synthetic workflow. CI tests Python3.11/3.13/3.14, frontend behavior/build/advisories, core Python advisories, schema/lock consistency, release installation, and authenticated container execution/restart. Optional embedding tests need provisioned caches. A manual OIDC publication workflow requires an owned PyPI name and configured protected `pypi` environment; ordinary pushes do not publish.

## Research evidence and remaining limits

The v0.1 pilot used Qwen2.5 0.5B and SmolLM2 360M through local Ollama on Apple M4, 30 prompts each from GSM8K and BoolQ, five repeats and a 128-token cap. Six real runs produced 900 generations. Three comparisons were inconclusive; one GSM8K comparison met its equivalence margin at very low absolute accuracy. See `docs/VALIDATION.md` and its recorded revision. Model/data licenses and exact samples are documented; raw weights/evidence remain ignored local artifacts.

Production engineering checks do not validate generalizability, domain safety, statistical power for a particular application or all model families. Remaining platform boundaries include individual identities/authorization, distributed jobs, HA, external retention/monitoring and fingerprinting optional embedding model revisions. The supported release does not claim those features. Do not describe protocol plans as completed experiments or promise zero bugs.

## Repository synchronization

After verified requested changes, commit source and lockfiles and push the current branch to its configured GitHub remote. Never force push, discard work or commit databases, secrets, dependencies, generated builds, environments, weights or raw evaluations. Report push failures accurately. The project instructions are preserved in `AGENTS.md`.

## Production checklist and publishing review — 1 December 2026 (0.2.1)

The supplied 78-point checklist is mapped item by item in `docs/PRODUCTION_REVIEW.md`. We retain the single-host/shared-workspace boundary and explicitly identify unimplemented infrastructure/organizational requirements, rather than claiming HA, tenant isolation, universal RTOs or legal compliance. Repository environment/protection inspection found no configured publishing environments and unprotected main; owner setup is described in `docs/PUBLISHING.md`. No registry upload or security-permission change is part of this review.

Schema 3 adds nullable idempotency key/request-digest columns and unique indexes to jobs and comparisons, preserving previous evidence. Server HTTP run/comparison admission requires a validated key. Queue admission checks replay before capacity/model discovery under the enqueue lock. Committed comparisons replay from stored results; conflicting reuse returns 409. Keys persist with evidence and are separately scoped by operation. Failed/uncommitted work does not become a fake success. The browser generates keys for new run/comparison requests and honors explicit keys/Headers objects on retries; SDK callers can supply keys. There are no automatic generation retries and therefore no retry amplification/jitter requirement in the current runner. New run/comparison IDs use full UUIDs.

Run listing batches observation counts with eager model/dataset loading; a query-count regression test prevents per-run SQL growth. Larger responses support gzip. Rejected requests now emit their actual HTTP status and request ID. Service/version fields are included in JSON logs, but exception diagnostics remain sensitive rather than claiming complete PII redaction. Ollama uses explicit connect/read timeouts, refuses redirects and fails incomplete/malformed nonstream responses. Read timeout is not a total inference wall-clock guarantee. The internal health probe refuses redirects and requires an actual ready response. Private workspace responses request no indexing.

Frontend optional model discovery failures no longer discard successful core workspace refreshes. A render error boundary offers recovery without exposing exception contents. Explicit user cancellation is distinct from a network timeout. Actual evidence remains the only source of displayed metrics.

Release 0.2.1 uses `dist/release/` for exactly one binary pair/metadata/checksum set and refuses stale contents. The backend and action refs are pinned. The builder validates matching wheel/sdist source and metadata, version, MIT license expression, packaged UI references, clean source-commit metadata and private/generated exclusions, then runs Twine strict validation. Distributed README links target the version tag. Local dirty builds can be inspected but cannot pass CI promotion validation.

The publication workflow accepts a successful push-to-main Verify DriftLab run ID, an existing matching version tag and a TestPyPI/PyPI target. It checks the repository/workflow/event/branch and every one of seven successful job gates, downloads that exact SHA-named artifact, validates checksums/source/version/clean state and uploads the same binary pair without rebuilding. OIDC is restricted to the final environment-bound publisher job, with attestations enabled. The default destination is TestPyPI. Owner-configured registry trust, protected environments, branch/tag protection and post-upload installation checks remain prerequisites; source tests cannot establish those external conditions.

CI adds Bandit medium/high findings, redacted full Git-history secret scanning and a critical runtime image vulnerability gate. Core advisories are checked independently of optional embeddings. The container is labeled with source SHA/version. A scanner pass does not prove the absence of all vulnerabilities, secrets or licensing obligations. Container/base-image scanning, owner identity exchange and external TLS/load/backup operations must be reported from their actual observed checks, not inferred from static configuration.

CI review follow-up: the local dataset reader now has an explicit `load_local_dataset` implementation, with `load_dataset` retained as an SDK compatibility wrapper. This avoids a Hugging Face scanner name collision without disabling B615. Release metadata retains strict checkout validation and reports changed paths to diagnose CI-generated files; no dirty artifact is promoted.

The clean-checkout gate found generated `src/driftlab.egg-info` files already tracked by the historical repository: editable installation regenerated them on Linux. They are removed from Git tracking while remaining locally available and ignored. Source-distribution metadata continues to be regenerated by setuptools as expected. This fixes the cause without weakening clean-artifact validation. The full-history secret scan and critical runtime-image scan passed on the review follow-up CI run.

## Authorized publishing preparation — 1 December 2026

The owner explicitly approved creation of `testpypi` and `pypi` GitHub environments, restricted to main, with VIVEKBSUTAR as required reviewer, self-review allowed and administrator bypass disabled. Both environments and main-only policies were created and checked. Release tag v0.2.1 points to verified commit 94558b5a7425bbada56a9f6b21b672d4e1f7d78c. The exact artifact from successful CI run 46600685009 was downloaded and passed source/wheel/UI/checksum validation. Registry publication has not happened: PyPI is awaiting owner completion of its new-device email confirmation and then trusted-publisher setup. No credential is stored in source, and the reviewed release binaries will not be rebuilt for promotion.


## PyPI-only owner handoff

At the owner's request, PyPI account sign-in and pending-publisher creation are performed directly by the owner; the assistant handles GitHub preparation, dispatch, authorized release review and post-upload verification. docs/PYPI_QUICKSTART.md supplies exact registry form values. The protected publication job can be staged behind environment review, but upload approval waits for confirmation that the publisher exists. No password/token is requested in chat. TestPyPI remains a separate optional rehearsal.

The final publication preflight found that GitHub's commits endpoint rejects a tags/-prefixed ref for this annotated tag. The gate now supplies the exact version tag (v0.2.1); the returned commit was verified against 94558b5a7425bbada56a9f6b21b672d4e1f7d78c. Repository/workflow/all-seven-job/commit/hash checks and the protected environment are retained. The reviewed package artifact and release tag are unchanged.


## PyPI publication completed — 1 December 2026

The owner configured the pending PyPI publisher for VIVEKBSUTAR/driftlab, publish.yml and environment pypi, and provided confirmation. The authorized protected job in workflow 46609877798 was approved and completed successfully. DriftLab 0.2.1 is public at https://pypi.org/project/driftlab/0.2.1/. Both registry file SHA-256 digests exactly match artifact 15462929641 from verified source commit 94558b5a7425bbada56a9f6b21b672d4e1f7d78c; the reviewed binaries were not rebuilt for upload. The pending publisher has been exercised through its OIDC workflow. TestPyPI was not used.

A fresh isolated Python 3.14 environment installed driftlab==0.2.1 and dependencies directly from public PyPI without a cache, checkout or editable install. pip check and driftlab version passed. The installed SDK recorded 320 synthetic generations and persisted a regression comparison; a temporary localhost process verified API readiness, worker/database state, bundled dashboard HTML and its JavaScript asset. That verification process was stopped afterward. This is an installation/integration smoke check, not a new real-model study, TLS/load test or assertion that all future dependency resolutions are safe.

Repository installation instructions now use pip install driftlab. Existing published 0.2.1 files remain immutable; documentation updates on main are for repository users and a future distribution. Any subsequent changed distribution requires a new version and fresh verified/tagged release rather than overwriting 0.2.1.


## Dependency branch maintenance — 11 December 2026

The owner authorized cleanup of the 17 existing Dependabot proposals (PRs #1–#17) and their branches. They target main and contain dependency manifests, lockfiles, workflow references or Docker image updates; none is a manually developed feature branch. Close these proposals without merging, then delete only their matching Dependabot refs. Closed PRs retain their review history and head commit IDs. No release tags, application code or installed dependency versions are changed.

Dependabot now checks all four ecosystems monthly, groups all routine updates per ecosystem and caps routine open PRs at one per ecosystem (up to four total). Major upgrades remain reviewable proposals within those groups; no auto-merge or ignore rule is introduced. Separate wildcard security groups are prepared without imposing the routine cadence/limit on security updates. GitHub currently reports security alerts disabled for this repository; this cleanup does not enable them or claim vulnerability coverage. The existing CI advisory checks remain in place.

Enable GitHub automatic deletion of merged PR branches. Closed unmerged branches still require explicit cleanup, as performed for the old backlog. The configuration must be committed on the default branch to take effect; only this maintenance configuration and decision log change on main. Future grouped PRs may appear after Dependabot processes the new configuration.


## Dependabot security alerts and grouped fixes — 11 December 2026

At the owner's request, enabled repository vulnerability alerts (including the dependency graph) and Dependabot automated security fixes. Verified the vulnerability-alert endpoint succeeds and automated-security-fixes reports enabled=true, paused=false. This supersedes the disabled-alert status recorded during the preceding cleanup.

The committed wildcard security groups remain separate from routine version-update groups for each configured ecosystem. Security fixes are event-driven and require review/CI; they are not delayed until the monthly routine-update check, auto-merged, or suppressed by the one-routine-PR-per-ecosystem limit. Grouping reduces PR noise, but is not a guaranteed global branch/PR cap: supported ecosystems, available fixes and resolver compatibility determine what Dependabot can produce. Automatic deletion of merged branches remains enabled. No advisory is dismissed or severity excluded to reduce noise.

The first post-enablement API query returned zero open Dependabot alerts and zero open PRs. GitHub processes the dependency graph and alerts asynchronously, so this initial result is not a completed vulnerability audit or a guarantee of future findings. Existing CI vulnerability checks remain independent. No application code, dependency locks, release tags or package version changed.


## Dependabot findings remediated — 11 December 2026

After successful dependency-update jobs, GitHub reported 30 open alerts (five medium, 25 low), all against filelock 4.2.10 in uv.lock. Grouped security PR #18 proposed 4.3.0; routine PR #19 included nine upgrades, including unrelated tooling/API changes and a Twine major upgrade. Their CI failed because Dependabot changed uv.lock without regenerating requirements.lock; the package audit still evaluated vulnerable 4.2.10. Do not bypass either the export-consistency check or the vulnerability gate.

Apply a scoped remediation on main: raise the direct filelock requirement to >=4.4.2,<5, resolve only filelock to 4.4.2 and regenerate the hash-pinned runtime export with the existing uv command. The minimum also prevents future source installs from selecting known older vulnerable versions. Version 4.4.2 contains additional upstream fixes beyond the alerts' 4.3.0 minimum. All other locked package versions remain unchanged. Workspace/schema/worker/execution/backup locks continue using the same FileLock API; no storage schema, statistical behavior, frontend behavior or runtime services change. No new ongoing infrastructure or performance overhead is introduced.

Validation: the synchronized locked Python environment passed the complete required tests/ invocation (85 passed, one optional embedding test skipped); existing tests exercise lock exclusion, jobs and backup/restore. Ruff check and format checks passed for 73 files. pip-audit of the regenerated runtime requirements found no known vulnerabilities. Future dependency PRs must regenerate requirements.lock from uv.lock before merging; security checks must not be suppressed. Close superseded security PR #18 and defer routine PR #19 without merging, removing their matching branches after the verified scoped fix lands. The routine upgrades remain future review work rather than being mixed into a security patch.

This updates repository source and deployments built from it. Published PyPI 0.2.1 files and release tags remain immutable; publishing the new minimum in a package requires a separately versioned release. Security scan results describe the current advisory database, not an absence-of-vulnerabilities guarantee.


## Integration of Arjun’s remediation work

Integrate Arjun4590/driftlab-remidiation through efdd3b7cc3a34b6105c94ca35fc9089aff9861c1, preserving its commit attribution and this repository’s security history. Retain our filelock >=4.4.2 floor and both synchronized locks rather than the fork’s older 4.3.3 pin; retain the canonical VIVEKBSUTAR repository instructions.

New dashboard behavior includes simplified navigation, progressive disclosure, run filters, persistent light/dark themes, bundled Inter Variable typography, and durable comparison submissions. API additions expose filtered runs and persistent comparison jobs. Schema 4 adds comparison_jobs; older schema-3 evidence is retained, while rollback requires the pre-upgrade backup. Existing synchronous comparison APIs remain available.

Recovery reuses durable validated scores, keeps portable workspace-relative paths, checks backup evidence including custom output locations, and synchronizes backup with admissions. New synthetic references include system prompts; task-identity/role-based seed streams separate new baseline/candidate samples while compatible historical jobs retain their original scheme. Partially scored embedding runs without pinned scoring cannot silently resume.

Statistical comparisons reject mixed real/synthetic evidence, expose legacy seed/configuration/permutation-budget limitations and require a conservative bounded prompt interval before equivalence or low-impact recommendations. This intentionally reduces false assurance at small sample sizes; independent prompt clusters remain an assumption. Historical pilot results retain their recorded old decision method and must not be relabelled as new-method findings. No new real-model experiment or PyPI publication is implied. CI runs main pushes and PRs to avoid duplicate dependency-branch runs without removing checks.

Integration review additionally makes browser session storage optional while preserving in-memory retry keys, and exposes the bounded equivalence interval in expanded dashboard evidence and Markdown reports. Regression tests cover independent/reorder-stable seed streams for explicit task IDs, tied-score equivalence rejection, mixed-evidence rejection, comparison queue capacity/replay/recovery/failure, ambiguous browser retry keys, storage-denied submissions and comparison-job polling.

Local verification passed 90 Python tests with one optional embedding test skipped, 14 frontend tests, TypeScript/Vite build, Ruff lint/format and Bandit medium/high scan. Python runtime and frontend advisory audits found no known vulnerabilities. The runtime export matches the retained lockfiles. A disposable browser workspace completed two synthetic runs (320 observations), a durable comparison with a recorded high-risk-regression verdict, mobile layout inspection, and light/dark persistence after reload. The temporary server was stopped; the original research workspace was not opened or migrated.


## Authorized 0.3.0 PyPI release preparation

The owner requested publication of all integrated changes. Use minor release 0.3.0 for the additive schema-4 comparison queue and changed statistical/seed semantics. Synchronize Python and frontend version metadata, retain existing dependency locks except the project version, document backup/rollback and historical-verdict boundaries, and keep 0.2.1 registry files/tags immutable. Publish only the exact artifact from successful push-to-main CI with a matching v0.3.0 tag, through the existing pypi environment/trusted-publisher workflow. Verify public registry hashes and a fresh outside-checkout installation afterward. No credentials or approval protections are weakened.


## PyPI 0.3.0 publication completed

The authorized protected publication run 48846438424 succeeded for source 04b172ef1d3a7087525164dc158d606b50555863/tag v0.3.0, promoting artifact 16557125865 from successful seven-job CI run 48846132594 without rebuilding. Both public PyPI distribution hashes exactly match the reviewed wheel and source archive. Existing 0.2.1 files and tags remain intact.

A fresh Python 3.14 virtual environment outside the checkout ran unpinned pip install driftlab against public PyPI with no cache and selected 0.3.0. pip check and driftlab version passed. The installed SDK produced 320 synthetic generations; the installed localhost API served its bundled dashboard/theme code/font, exposed stored evidence, and completed a durable comparison job with a saved high-risk-regression result and bounded-equivalence details. The temporary server was stopped. This is functional release verification, not a new model-quality study or an operator deployment/load audit.
