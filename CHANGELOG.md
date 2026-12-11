# Changelog

## 0.3.0

- Added persistent background comparison jobs, restart recovery, filtered run discovery, and browser retry-key retention. The synchronous comparison endpoint remains available.
- Simplified dashboard navigation and advanced controls; added persistent light/dark themes, bundled Inter Variable fonts, and readable evidence views.
- Improved backup portability for custom artifact locations, restored-evidence validation, durable score reuse, and admission coordination.
- Introduced task-identity/role seed streams for new runs, full-context synthetic references, mixed real/synthetic comparison rejection, and conservative bounded-interval equivalence checks with explicit design limitations.
- Raised filelock to >=4.4.2,<5 and synchronized hash-pinned runtime dependencies.
- Added regression coverage for comparison queues, statistical safeguards, seed streams, and browser storage/retry behavior.

### Upgrade notes

- Back up existing workspaces before upgrade. Schema 4 adds comparison_jobs while retaining existing evidence; rollback requires the pre-upgrade backup.
- Small-sample comparisons that previously met equivalence may now be inconclusive. Historical results retain their recorded method; this release does not add a new real-model study.
- Python 3.11–3.14 remains supported. The wheel includes the frontend; Node and Ollama are unnecessary for synthetic evaluations. Real inference still requires a configured backend and model weights.

## 0.2.1

- Added persistent idempotency keys for runs/comparisons (required in HTTP server mode), conflict detection and concurrent replay/restart tests. New run/comparison IDs use full UUIDs; schema 3 adds nullable key/digest fields and uniqueness indexes.
- Batched run-list observation counts, added gzip, corrected request logs for rejected requests, and bounded connect/read timeouts with redirect/incomplete-response rejection.
- Added frontend render recovery, optional-model discovery degradation and automatic submission keys.
- Added strict Twine/source-wheel/UI/version/hash checks, clean source commit metadata, and a dedicated non-stale release directory. Publication now promotes successful push-to-main CI artifacts with matching version tags through TestPyPI/PyPI OIDC instead of rebuilding.
- Pinned action/build references; added Bandit, redacted Git-history secret scanning and a critical image vulnerability gate. Documented all 78 production requirements and remaining operator-owned launch conditions.

## 0.2.0

Production-oriented single-workspace release. This is not a multi-tenant or high-availability platform.

### Added

- Shared bearer authentication and signed, expiring HttpOnly browser sessions; secure server mode, host/origin validation, body and admission limits, request IDs and JSON logs.
- Persistent SQLite jobs, one-worker ownership, resumable generations, cancellation, partial evidence preservation and worker-aware readiness.
- Versioned additive schema upgrades, unique evidence constraints, atomic manifests, synced JSONL writes and interrupted-tail quarantine.
- Portable checksum-verified backups and safe restore into new workspaces.
- Configurable risk policies preserved with comparison evidence; token/finish provenance and truncation warnings.
- Packaged dashboard authentication, actual workspace-wide metrics, artifact downloads and explicit partial-page exports.
- Nonroot container, TLS proxy example, lockfiles, dependency checks, frontend tests and container workflow checks.

### Compatibility changes

- HTTP `POST /runs` returns **202** and a queued `run_id`; poll for completion before comparing. Synchronous HTTP execution is removed. SDK/CLI calls remain synchronous.
- HTTP database URLs and filesystem output paths are rejected. Infrastructure is operator configured.
- Python support is 3.11–3.14. Frontend builds require Node 22.22.2+, 24.15+, or 26.x.
- Generation seeds use a 63-bit NumPy SeedSequence scheme. v0.1 runs remain readable but exact historical replay requires their recorded prior revision.
- `/docs` and `/redoc` are disabled; authenticated `/openapi.json` provides the contract without external CDN dependencies.
- Repeated identical prompt/system contexts are rejected to prevent inflated prompt sample counts.
- Upgrade storage from backup; schema downgrade is unsupported. Old evidence lacks new optional provenance fields.

## 0.1.0

Local research implementation with Python SDK/CLI, dashboard, statistical comparisons, evidence exports and a small two-family/two-dataset Ollama pilot. Historical results and limitations are recorded in `docs/VALIDATION.md`.
