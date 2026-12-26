# T3 Cockpit project plan

## Current direction

**Goal** — Make Cockpit a project manager that can move approved work forward in T3 Code, verify the outcome and bring decisions back to the operator.

**Next** — Complete the first unfinished milestone below, starting with a tested account of when a native T3 check must stop (A1).

**Watch** — A scheduled message, an answer sent and work resuming are three different events. Keep private automation in place until the replacement can prove the last one and recover from uncertainty without repeating actions.

Autonomous project management is now the first priority. It supersedes the earlier UI-polish-first order. The four priorities below are agreed direction. Milestones describe proposed ways to deliver them. The operator's decisions in the PM conversation and the live routine define authority. Changes to scope, cost, permissions and rollout stay with the operator.

Use T3 for authentication, conversations, rendering, live updates and machine management. Retire the prototype's duplicates as those paths are verified. Keep private data and controls out of the desktop build.

## Autonomous progress trial

**Baseline, 26 December 2026** — The original two-hour routine only requested reports. The operator requested autonomous progress before its first run. A schedule or [PM brief](../docs/guide.md#work-with-a-pm) alone cannot establish an outcome.

The trial measures whether each eligible run completes one useful step and the next run continues from it. Compare consecutive scheduled replies with the actual changes, tests and thread history. Exclude manual runs, skipped intervals and work independently completed by other threads.

| Observation | What it demonstrates |
| --- | --- |
| A reply identifies the new priority and the first open milestone | The PM found the plan. |
| A reply resolves an open question with a new, checkable source and narrows the remaining work | The PM advanced the investigation. |
| A later reply builds on that finding, resolves another question or isolates a specific decision | The PM carried progress across runs. |
| A reply repeats the roadmap, reports dispatch or credits unrelated work | No demonstrated progress on this plan. |
| An approved change has a matching run, a verified result and evidence linking it to the PM action | The PM advanced implementation. |

Each completed step has a dated checkpoint with the milestone, actual change, evidence, remaining uncertainty and next dependency. Keep private identifiers in the PM conversation. The latest verified evidence takes precedence over a stale checklist. Blocked or unverified items stay open.

## Progress

No scheduled outcomes recorded yet.

## 1. Autonomous check-ins using native T3

### A1. Determine when a check must stop

Can the pinned T3 release prevent a second action when the target thread is busy or its state is unknown?

The deliverable is a short comparison in the repository of **busy**, **queued**, **queue unreadable**, **paused during lookup** and **idle with an outstanding question**. For each case, distinguish what the scheduler actually does from what Cockpit needs. Cite the relevant code or existing test and identify the smallest missing safeguard. Use a focused simulated test to resolve a gap where feasible. Unknown behavior stays marked unknown.

Starting evidence includes the [version pin](../UPSTREAM_VERSION), [queue test](../integration/check-in.test.patch), [T3 dispatch logic](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/apps/server/src/scheduledTasks/ScheduledTaskService.ts#L1234-L1280) and [documented limitations](../docs/guide.md#limits-on-unattended-work).

### A2. Identify proof of progress

Which native records distinguish a delivered message, a closed question and actual resumed work? Map one existing question and one follow-up from project history where available. Identify the environment, checkout, thread, run, request and subsequent progress evidence needed to match them. Keep private identifiers in the PM conversation. Missing evidence is a finding. No live test sends are needed.

**Decision after A1 and A2** — Which checks can T3 enforce directly, which still require a private coordinator, and which actions must remain manual? A recommendation needs evidence for read-only assessment, a durable one-action limit and recovery after an uncertain result.

### A3. Prove bounded intervention — proposed implementation

- [ ] Model a check with synthetic threads and a simulated clock. Separate observation from action. No action is possible without explicit consent for the scope and a current PM assignment.
- [ ] Demonstrate one routine answer supported by a prior decision **or** one follow-up on idle, approved, unfinished work. Recheck the target, run, request, permissions and pause state immediately before acting. Escalate ambiguous questions, approvals and scope changes.
- [ ] Prove that repeated ticks, a restart, a changed PM, a stale request, an unreadable queue and a lost receipt cannot cause a second send. Reconcile uncertain delivery before any retry.
- [ ] In a separately authorized pilot, show that a later check verifies resumed progress or reports exactly what is blocking it. Stop on completion, pause or a decision that needs the operator. Only one scheduler may act on a scope.

**Exit evidence** — Passing failure-case tests and a trace from an approved stalled task through one intervention to verified progress. A later check leaves completed work alone.

## 2. PM onboarding and handover

- [ ] Combine native GitHub clone, project registration and confirmed PM kickoff. Resume a partial setup without cloning twice or starting another PM.
- [ ] Share one versioned PM assignment per environment and checkout. Verify automatic pinning separately. Replacing a PM carries forward confirmed decisions, offers a fresh start and invalidates stale controls and schedules.
- [ ] Open native PM chat alongside the dashboard. Preserve the selected checkout, conversation and unsent drafts when switching between PM and work.

**Exit evidence** — Two clients agree on the replacement PM, a stale client cannot overwrite it, a failed pin can be retried independently and the former PM can no longer act.

## 3. Work intake and issue management

- [ ] Turn a reviewed brief into one verified native work thread. Keep tracking, review and launch separate. A lost launch reply must be recoverable without duplicating work.
- [ ] Import reviewed issues in batches as proposals. Match the repository, deduplicate by source, preserve prior decisions and keep issue text separate from authorization.
- [ ] Show PM next steps across projects, global thread filters and checkpoint history. Identify the source checkout and age of each summary. Show missing or stale coverage explicitly.

**Exit evidence** — Importing the same batch twice preserves one entry per issue. Only approved work starts, in the intended checkout. Its thread and checkpoint are reachable from the portfolio.

## 4. Approval and evidence workflows

- [ ] Bind approval to the exact scope, policy version and revision. Require fresh review after a change. For site work, reserve a staging target exclusively and retain rollback evidence.
- [ ] Persist action receipts, independent QA evidence for the exact candidate and the decision history. Recover an interrupted operation from durable records without repeating it.
- [ ] Compare the [native feature workflow](../workflows/cockpit-feature.ts) with those requirements. Retire each private component only after equivalent behavior and rollback have been demonstrated.

**Exit evidence** — A stale approval, mismatched QA result, competing staging claim and duplicate dispatch are all rejected. A restart preserves the history. Publishing, merging and deployment remain separate human decisions.

## Completion

Completion requires evidence for all four outcomes and an explicit account of any remaining private dependency. Implementation milestones need reviewed changes and relevant tests, including the [desktop rebuild after each commit](../AGENTS.md#rebuild-the-desktop-after-every-commit). A scheduled report alone cannot close an implementation milestone.
