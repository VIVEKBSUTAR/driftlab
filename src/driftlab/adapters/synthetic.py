"""Explicit reference-based synthetic adapter, reproducible per generation seed."""

import numpy as np
from driftlab.adapters.mock import MockAdapter


class SyntheticAdapter(MockAdapter):
    def __init__(self, references, profile="stable", *, legacy=False):
        super().__init__()
        self.references = {
            (key, None) if isinstance(key, str) and not legacy else key: value
            for key, value in references.items()
        }
        self.profile = profile
        self.legacy = legacy

    def generate(self, prompt, system_prompt=None, config=None):
        rng = np.random.default_rng(config.seed)
        success = rng.random() < (0.95 if self.profile == "stable" else 0.45)
        key = prompt if self.legacy else (prompt, system_prompt)
        return {
            "text": self.references[key] if success else "synthetic incorrect output",
            "latency_ms": 0.0,
            "finish_reason": "stop",
            "prompt_tokens": 0,
            "completion_tokens": 0,
        }

    def describe(self):
        return {
            **super().describe(),
            "identifier": f"mock-{self.profile}",
            "profile": self.profile,
            "backend_version": "seeded-reference-v2" if self.legacy else "seeded-reference-v3",
        }
