import { Link } from "@tanstack/react-router";
import { readWorkflowQuestion } from "@t3tools/client-runtime/workflows";
import { EnvironmentId, type WorkflowRun, type WorkflowQuestion } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { ArrowUpRightIcon, WorkflowIcon } from "lucide-react";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";
import type { Inventory, Project } from "../portfolio/projects";

export function aboutProject(run: Pick<WorkflowRun, "subject" | "tags">, project: Project) {
  const { subject } = run;
  const address = subject?.address;
  if (address && typeof address === "object" && !Array.isArray(address) && "projectId" in address) {
    return (
      address.projectId === project.ref.projectId &&
      (!("environmentId" in address) ||
        address.environmentId === null ||
        address.environmentId === project.ref.environmentId)
    );
  }
  return run.tags?.includes("cockpit-project:" + project.ref.projectId) === true;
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
      {visible.length === 0 && (
        <p className="py-1 text-xs text-muted-foreground">
          {project ? gt`No recent runs linked to this checkout.` : gt`No decisions in recent runs.`}
        </p>
      )}
      {visible.slice(0, 5).map((run) => {
        const question = open.get(run.runId)?.[0];
        return (
          <Link
            key={run.runId}
            to="/workflows"
            search={{ env: environmentId, run: run.runId }}
            className="flex items-center gap-2 rounded-md py-2 text-sm hover:bg-accent"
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
  const query = useEnvironmentQuery(
    serverEnvironment.workflowsLive({ environmentId, input: {} }),
    useMessages(),
  );
  return (
    <section className="mt-4 rounded-lg border px-3 py-2">
      <Link
        to="/workflows"
        search={{ env: environmentId, ...(!project ? { view: "queue" as const } : {}) }}
        className="flex items-center gap-2 text-sm font-medium hover:underline"
      >
        <WorkflowIcon className="size-4" />
        {project ? <T>Workflow history</T> : <T>Workflow inbox</T>}
        <span className="ml-auto truncate text-xs text-muted-foreground">{label}</span>
        <ArrowUpRightIcon className="size-3.5" />
      </Link>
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
    </section>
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
