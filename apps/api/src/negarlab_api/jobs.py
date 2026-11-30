from __future__ import annotations

import asyncio
import logging
import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from datetime import UTC, datetime

from .errors import ApiError

logger = logging.getLogger(__name__)

TERMINAL_STATUSES = {"done", "cancelled", "failed"}

JobHandler = Callable[["Job"], Awaitable[dict[str, object] | None]]
JobValidator = Callable[[dict[str, object]], None]


class JobCancelled(Exception):
    """Raised by a handler when the job's cancel event is set."""


@dataclass
class Job:
    id: str
    task: str
    params: dict[str, object]
    status: str = "queued"
    progress: int = 0
    message: str | None = None
    result: dict[str, object] | None = None
    error: str | None = None
    created_at: datetime = field(default_factory=lambda: datetime.now(UTC))
    cancel_event: asyncio.Event = field(default_factory=asyncio.Event)
    done_event: asyncio.Event = field(default_factory=asyncio.Event)

    def report(self, progress: int, message: str | None = None) -> None:
        self.progress = max(0, min(99, progress))
        if message is not None:
            self.message = message

    def check_cancelled(self) -> None:
        if self.cancel_event.is_set():
            raise JobCancelled

    def snapshot(self) -> dict[str, object]:
        snapshot: dict[str, object] = {
            "job_id": self.id,
            "task": self.task,
            "status": self.status,
            "progress": self.progress,
            "message": self.message,
        }
        if self.result is not None:
            snapshot["result"] = self.result
        if self.error is not None:
            snapshot["error"] = self.error
        return snapshot


class JobRegistry:
    """In-process job runner. One API process per deployment (see compose.yaml)."""

    def __init__(
        self,
        max_concurrency: int = 2,
        step_delay_ms: int = 50,
        handlers: dict[str, JobHandler] | None = None,
        validators: dict[str, JobValidator] | None = None,
    ) -> None:
        self._semaphore = asyncio.Semaphore(max(1, max_concurrency))
        self._step_delay = max(0, step_delay_ms) / 1000.0
        self._jobs: dict[str, Job] = {}
        self._handlers: dict[str, JobHandler] = {"progress-demo": self._progress_demo}
        self._handlers.update(handlers or {})
        self._validators: dict[str, JobValidator] = validators or {}

    async def submit(self, task: str, params: dict[str, object]) -> str:
        handler = self._handlers.get(task)
        if handler is None:
            raise ApiError("unknown_task", 422, f"Unknown task: {task}")
        validator = self._validators.get(task)
        if validator is not None:
            validator(params)
        job = Job(id=uuid.uuid4().hex, task=task, params=params)
        self._jobs[job.id] = job
        asyncio.create_task(self._run(job, handler))
        return job.id

    def get(self, job_id: str) -> dict[str, object] | None:
        job = self._jobs.get(job_id)
        return job.snapshot() if job is not None else None

    async def cancel(self, job_id: str) -> bool:
        job = self._jobs.get(job_id)
        if job is None or job.status in TERMINAL_STATUSES:
            return False
        job.cancel_event.set()
        if job.status == "queued":
            job.status = "cancelled"
            job.message = "Cancelled"
            job.done_event.set()
            return True
        await job.done_event.wait()
        return True

    async def _run(self, job: Job, handler: JobHandler) -> None:
        async with self._semaphore:
            if job.cancel_event.is_set():
                job.status = "cancelled"
                job.message = "Cancelled"
                job.done_event.set()
                return
            job.status = "running"
            try:
                job.result = await handler(job)
                job.status = "done"
                job.progress = 100
                job.message = "Done"
            except JobCancelled:
                job.status = "cancelled"
                job.message = "Cancelled"
            except ApiError as exc:
                job.status = "failed"
                job.error = exc.code
                job.message = exc.message
            except Exception:
                logger.exception("Job %s failed", job.id)
                job.status = "failed"
                job.error = "job_failed"
                job.message = "Job failed"
            finally:
                job.done_event.set()

    async def _progress_demo(self, job: Job) -> None:
        steps = _clamp_steps(job.params.get("steps"))
        for step in range(1, steps + 1):
            await asyncio.sleep(self._step_delay)
            job.check_cancelled()
            job.progress = round(step / steps * 100)


def _clamp_steps(value: object) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        return 5
    return max(1, min(20, value))
