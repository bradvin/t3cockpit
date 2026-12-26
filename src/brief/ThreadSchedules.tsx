import { Link } from "@tanstack/react-router";
import type { ScheduledTask, ScopedProjectRef, ThreadId } from "@t3tools/contracts";
import { T, useGT, useMessages } from "gt-react";
import { CalendarClockIcon } from "lucide-react";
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
  return (
    <section
      aria-label={gt`T3 schedules`}
      className="mt-4 border-t pt-3 text-xs text-muted-foreground"
    >
      <h3 className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
        <CalendarClockIcon aria-hidden className="size-3.5" />
        <T>T3 schedules for this thread</T>
      </h3>
      {query.error ? (
        <p role="status">
          <T>Could not verify T3 schedules.</T>
        </p>
      ) : !query.isSuccess || !tasks ? (
        <p role="status">
          <T>Checking T3 schedules…</T>
        </p>
      ) : tasks.length === 0 ? (
        <p>
          <T>No T3 tasks listed for this thread.</T>
        </p>
      ) : (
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
      <p className="mt-1">
        <T>Private PM check-ins are tracked separately in the private cockpit.</T>
      </p>
    </section>
  );
}
