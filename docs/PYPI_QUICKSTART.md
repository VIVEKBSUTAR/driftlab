# Install and publish DriftLab

DriftLab **0.3.0 is published** at https://pypi.org/project/driftlab/0.3.0/. The existing trusted publisher is configured; no PyPI account changes, API token or manual upload are needed.

## Install or upgrade

Use Python 3.11–3.14:

```bash
python -m pip install --upgrade driftlab
driftlab version
driftlab serve
```

Expected version: `DriftLab v0.3.0`. Open http://127.0.0.1:8000/app/. The wheel includes the themed dashboard; Node is not required. Real-model evaluations additionally require an inference backend and model weights.

Back up an existing workspace before upgrading to schema 4. Rollback requires the pre-upgrade backup. New comparisons apply stricter equivalence checks; historical saved verdicts retain their original method.

## Verified publication

- Tag: `v0.3.0`.
- Source: `04b172ef1d3a7087525164dc158d606b50555863`.
- Successful verification: [48846132594](https://github.com/VIVEKBSUTAR/driftlab/actions/runs/48846132594), all seven jobs passed.
- Artifact: `16557125865`, `driftlab-release-04b172ef1d3a7087525164dc158d606b50555863`.
- Successful publication: [48846438424](https://github.com/VIVEKBSUTAR/driftlab/actions/runs/48846438424).
- Public wheel and source SHA-256 digests match the reviewed CI files exactly.
- Fresh unpinned `pip install driftlab` from public PyPI selected 0.3.0. Dependency consistency, CLI, SDK, 320 synthetic generations, bundled dashboard/fonts, API, database/worker and durable comparison checks passed outside the checkout. This is an installation smoke check, not new real-model benchmark evidence.

## Future releases

Follow [PUBLISHING.md](PUBLISHING.md): choose a new version, pass push-to-main CI, tag that exact commit, and dispatch `publish.yml` with the successful run ID, version tag and `target=pypi`. The existing protected environment requires approval before OIDC publication. Promote the verified artifact without rebuilding. Never overwrite a published version or move a release tag. TestPyPI is a separate optional rehearsal.
