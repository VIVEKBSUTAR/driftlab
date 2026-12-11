"""Exercise saved evidence through the shared application service."""

from contextlib import closing

import pytest
from driftlab import DriftLab
from driftlab.store.jsonl import read_observation_records


def test_persisted_runs_and_comparison(tmp_path):
    lab = DriftLab(tmp_path)
    try:
        baseline = lab.run(model="mock", repeats=5)
        candidate = lab.run(
            model="mock", run_type="candidate", repeats=5, mock_profile="regression"
        )
        detail = lab.get_run(baseline.run_id)
        assert detail["status"] == "completed"
        assert detail["synthetic"] is True
        assert len(detail["observations"]) == 160
        assert len(detail["aggregates"]) == 64
        assert all(o["scores"] for o in detail["observations"])
        result = lab.compare(baseline.run_id, candidate.run_id, n_resamples=100, n_permutations=100)
        assert len(result["verdicts"]) == 4
        assert result["config"]["correction"] == "Holm"
        assert all(
            v["details"]["noise_source"] == "baseline repeat bootstrap" for v in result["verdicts"]
        )
        assert lab.get_comparison(result["id"]) == result
        assert lab.list_comparisons()[0] == result
        with pytest.raises(ValueError, match="different runs"):
            lab.compare(baseline.run_id, baseline.run_id)
    finally:
        lab.close()


def test_failed_generation_remains_real_failure(tmp_path):
    class BrokenAdapter:
        def describe(self):
            return {"family": "test", "identifier": "broken", "digest": "test"}

        def generate(self, **kwargs):
            raise RuntimeError("inference failed")

    lab = DriftLab(tmp_path)
    try:
        with pytest.raises(RuntimeError, match="inference failed"):
            lab.run(model="broken", adapter=BrokenAdapter())
        record = lab.list_runs()[0]
        assert record["status"] == "failed"
        assert record["observations_count"] == 1
        assert "inference failed" in record["error"]
        with pytest.raises(LookupError):
            lab.get_comparison("missing")
    finally:
        lab.close()


def test_role_seeds_are_independent_and_task_order_stable(tmp_path):
    tasks = [
        dict(id=str(i), task_key=str(i), prompt=f"Question {i}", expected_output=str(i))
        for i in range(2)
    ]
    with closing(DriftLab(tmp_path)) as lab:
        baseline = lab.run(tasks=tasks, repeats=3)
        reordered = lab.run(tasks=list(reversed(tasks)), repeats=3)
        candidate = lab.run(tasks=tasks, repeats=3, run_type="candidate")

        def seeds(run):
            return {
                (o["task_id"], o["repeat_index"]): o["seed"]
                for o in read_observation_records(run.jsonl_path)
            }

        assert seeds(baseline) == seeds(reordered)
        assert all(value != seeds(candidate)[key] for key, value in seeds(baseline).items())


def test_tied_scores_do_not_prove_small_sample_equivalence(tmp_path):
    class ConstantAdapter:
        def describe(self):
            return {"family": "test", "identifier": "constant", "digest": "constant-v1"}

        def generate(self, **kwargs):
            return {"text": "correct", "latency_ms": 0.0}

    tasks = [
        dict(id=str(i), task_key=str(i), prompt=f"Question {i}", expected_output="correct")
        for i in range(10)
    ]
    with closing(DriftLab(tmp_path)) as lab:
        baseline = lab.run(
            tasks=tasks, adapter=ConstantAdapter(), repeats=3, metrics=["exact_match"]
        )
        candidate = lab.run(
            tasks=tasks,
            adapter=ConstantAdapter(),
            repeats=3,
            metrics=["exact_match"],
            run_type="candidate",
        )
        result = lab.compare(baseline.run_id, candidate.run_id, n_resamples=100, n_permutations=100)
        assert result["recommendation"] == "review"
        verdict = result["verdicts"][0]
        assert verdict["status"] == "insufficient_evidence"
        assert verdict["ci_low"] == verdict["ci_high"] == 0
        assert verdict["details"]["equivalence_interval"][1] > verdict["margin"]
        synthetic = lab.run(tasks=tasks, repeats=3, metrics=["exact_match"], run_type="candidate")
        with pytest.raises(ValueError, match="synthetic"):
            lab.compare(baseline.run_id, synthetic.run_id)
