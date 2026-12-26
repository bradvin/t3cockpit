import { Link } from "@tanstack/react-router";
import type { ScheduledTask, ScopedProjectRef, ThreadId } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { ArrowUpRightIcon, CalendarClockIcon, ChevronRightIcon } from "lucide-react";
import { ScheduledRelativeLabel } from "~/components/settings/ScheduledRelativeLabel";
import { useEnvironmentQuery } from "~/state/query";
import { serverEnvironment } from "~/state/server";

function Timing({ task }: { task: ScheduledTask }) {
  if (task.blockedByPolicy) return <T>Blocked by policy</T>;
  if (!task.enabled) return <T>Disabled</T>;
  if (task.schedule.type === "webhook") return <T>On webhook</T>;
  return task.nextRunAt ? (
    <>
      <T>Next run</T> <ScheduledRelativeLabel value={task.nextRunAt} />
    </>
  ) : (
    <T>No next run listed</T>
  );
}

export function AllSchedules({
  project,
  nested = false,
}: {
  project: ScopedProjectRef;
  nested?: boolean;
}) {
  return (
    <Link
      className="flex min-h-11 items-center gap-2 text-sm hover:underline"
      to="/settings/scheduled-tasks"
      search={{ environmentId: project.environmentId }}
    >
      <CalendarClockIcon aria-hidden className="size-4 text-muted-foreground" />
      {nested ? <T>Open all schedules</T> : <T>Schedules</T>}
      <ArrowUpRightIcon className="ml-auto size-4 text-muted-foreground" />
    </Link>
  );
}

// A native task can target a PM thread without being a private PM check-in.
// Keep these two sources separate. T3 owns all schedule edits and dispatch.
export function ThreadSchedules({
  project,
  threadId,
}: {
  project: ScopedProjectRef;
  threadId: ThreadId;
}) {
  const gt = useGT();
  const { environmentId, projectId } = project;
  const query = useEnvironmentQuery(
    serverEnvironment.scheduledTasksLive({ environmentId, input: {} }),
    useMessages(),
  );
  const tasks = query.data?.tasks.filter(
    (task) => task.projectId === projectId && task.threadId === threadId,
  );
  const failed = tasks?.filter((t) => t.lastRunStatus === "failed").length ?? 0;
  const blocked = tasks?.some((t) => t.blockedByPolicy);
  return (
    <section aria-label={gt`T3 schedules`}>
      <details className="group text-xs text-muted-foreground">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 [&::-webkit-details-marker]:hidden">
          <CalendarClockIcon aria-hidden className="size-4" />
          <span className="mr-auto text-sm text-foreground">
            <T>Schedules</T>
          </span>
          {query.error ? (
            <span role="status" className="text-destructive">
              <T>Could not verify</T>
            </span>
          ) : !query.isSuccess || !tasks ? (
            <T>Checking…</T>
          ) : failed ? (
            <span className="font-medium text-destructive">{gt`${{ count: failed }} failed`}</span>
          ) : blocked ? (
            <span className="text-warning-foreground">
              <T>Blocked by policy</T>
            </span>
          ) : (
            tasks.length
          )}
          <ChevronRightIcon className="size-4 group-open:rotate-90" />
        </summary>
        <p className="pb-1">
          <T>T3 schedules for this thread</T>
        </p>
        {query.isSuccess && !query.error && tasks && (
          <ul className="divide-y">
            {tasks.map((task) => (
              <li
                key={task.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5 max-sm:py-0"
              >
                <Link
                  to="/settings/scheduled-tasks"
                  search={{ environmentId, taskId: task.id }}
                  className="max-sm:inline-flex max-sm:min-h-11 max-sm:items-center text-foreground underline underline-offset-2 [overflow-wrap:anywhere]"
                >
                  {task.title}
                </Link>
                <span>
                  {task.lastRunStatus === "running" && <T>Dispatching · </T>}
                  {task.lastRunStatus === "failed" && (
                    <span className="font-medium text-destructive">
                      <T>Last dispatch failed · </T>
                    </span>
                  )}
                  <Timing task={task} />
                </span>
              </li>
            ))}
          </ul>
        )}
        <AllSchedules project={project} nested />
        <p className="pb-3">
          <T>Private PM check-ins are tracked separately in the private cockpit.</T>
        </p>
      </details>
    </section>
  );
}
