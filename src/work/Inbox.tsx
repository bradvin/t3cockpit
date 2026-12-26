import { Link } from "@tanstack/react-router";
import { readWorkflowQuestion } from "@t3tools/client-runtime/workflows";
import { EnvironmentId, type WorkflowRun, type WorkflowQuestion } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { ArrowUpRightIcon, WorkflowIcon } from "lucide-react";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import type { Inventory, Project } from "../portfolio/projects";

import { ActivityRow } from "../portfolio/ActivityRow";
import { workflowProject } from "./scope";
export function aboutProject(run: Pick<WorkflowRun, "subject" | "tags">, project: Project) {
  return workflowProject(run, project.ref.environmentId) === project.ref.projectId;
}

export function RunLinks({
  environmentId,
  runs,
  questions,
  project,
}: {
  environmentId: EnvironmentId;
  runs: readonly WorkflowRun[];
  questions: readonly WorkflowQuestion[];
  project?: Project | undefined;
}) {
  const gt = useGT();
  const open = new Map<string, WorkflowQuestion[]>();
  for (const question of questions) {
    const list = open.get(question.runId) ?? [];
    list.push(question);
    open.set(question.runId, list);
  }
  const linked = runs.filter((run) => !project || aboutProject(run, project));
  const weight = (run: WorkflowRun) =>
    open.has(run.runId)
      ? 0
      : run.status === "paused"
        ? 1
        : run.status === "running" || run.status === "waiting"
          ? 2
          : 3;
  const rows = linked.toSorted((a, b) => weight(a) - weight(b));
  const labels = {
    running: gt`Running`,
    paused: gt`Paused`,
    waiting: gt`Waiting`,
    completed: gt`Completed`,
    cancelled: gt`Cancelled`,
    stopped: gt`Stopped`,
    skipped: gt`Skipped`,
  };
  const visible = project ? rows : rows.filter((r) => weight(r) < 2);
  return (
    <>
      {visible.length === 0 && !project && (
        <p className="py-1 text-xs text-muted-foreground">{gt`No decisions in recent runs.`}</p>
      )}
      {visible.slice(0, 5).map((run) => {
        const question = open.get(run.runId)?.[0];
        return (
          <Link
            key={run.runId}
            to="/workflows"
            search={{ env: environmentId, run: run.runId }}
            className="flex min-h-11 items-center gap-2 rounded-md py-2 text-sm text-foreground hover:bg-accent"
          >
            <span className="min-w-0 flex-1 truncate">
              {question ? readWorkflowQuestion(question).title : run.title || run.workflow}
            </span>
            <span
              className={
                weight(run) < 2
                  ? "text-xs text-warning-foreground"
                  : "text-xs text-muted-foreground"
              }
            >
              {question ? gt`Needs input` : labels[run.status]}
            </span>
            <ArrowUpRightIcon className="size-3.5 shrink-0" />
          </Link>
        );
      })}
      {visible.length > 5 && (
        <Link className="text-xs underline" to="/workflows" search={{ env: environmentId }}>
          <T>View all runs</T>
        </Link>
      )}
    </>
  );
}

function EnvironmentRuns({
  environmentId,
  label,
  project,
}: {
  environmentId: EnvironmentId;
  label: string;
  project?: Project | undefined;
}) {
  const gt = useGT();
  const query = useEnvironmentQuery(
    serverEnvironment.workflowsLive({ environmentId, input: {} }),
    useMessages(),
  );
  const rows = (
    <>
      {query.error ? (
        <p role="status">
          <T>Could not verify workflow runs.</T>
        </p>
      ) : !query.data ? (
        <p role="status">
          <T>Loading runs…</T>
        </p>
      ) : (
        <>
          <RunLinks
            environmentId={environmentId}
            project={project}
            runs={query.data.runs}
            questions={query.data.questions}
          />
          {query.data.unlisted && (
            <p className="text-xs text-muted-foreground">
              <T>Partial history. Open Workflows for more.</T>
            </p>
          )}
        </>
      )}
    </>
  );
  const link = (
    <Link
      to="/workflows"
      search={{ env: environmentId, ...(!project ? { view: "queue" as const } : {}) }}
      className="flex min-h-9 items-center gap-2 text-foreground hover:underline"
    >
      {project ? (
        <T>Open Workflows</T>
      ) : (
        <>
          <WorkflowIcon className="size-4" />
          <T>Workflow inbox</T> {label}
        </>
      )}
      <ArrowUpRightIcon className="ml-auto size-4 text-muted-foreground" />
    </Link>
  );
  if (!project)
    return (
      <section className="text-xs text-muted-foreground">
        {link}
        {rows}
      </section>
    );
  const count = query.data?.runs.filter((run) => aboutProject(run, project)).length;
  return (
    <ActivityRow
      title={gt`Workflow history`}
      icon={WorkflowIcon}
      status={query.error ? <T>Could not verify</T> : (count ?? <T>Checking…</T>)}
    >
      {count === 0 && !query.error && <T>No recent runs.</T>}
      {rows}
      {link}
    </ActivityRow>
  );
}

export function Inbox({ inventory, project }: { inventory: Inventory; project?: Project }) {
  return (
    <>
      {[...inventory.machines].map(([id, m]) =>
        m.state === "live" &&
        m.workflows &&
        m.canReadBriefs &&
        (!project || project.ref.environmentId === id) ? (
          <EnvironmentRuns
            key={id}
            environmentId={EnvironmentId.make(id)}
            label={m.label}
            project={project}
          />
        ) : null,
      )}
    </>
  );
}
