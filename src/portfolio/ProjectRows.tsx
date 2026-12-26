import { Link } from "@tanstack/react-router";
import { scopedProjectKey } from "@t3tools/client-runtime/environment";
import { T, useGT } from "gt-react";
import {
  CheckIcon,
  ChevronRightIcon,
  GitBranchIcon,
  MessageSquareIcon,
  MonitorIcon,
} from "lucide-react";
import { ProjectFavicon } from "~/components/ProjectFavicon";
import { Badge } from "~/components/ui/badge";
import { buildThreadRouteParams } from "~/threadRoutes";
import { repositoryKey } from "../native/repositories";
import type { Conversation, Project, ProjectGroup } from "./projects";

const rowClass =
  "flex min-w-0 items-center gap-3 rounded-lg px-3 py-3 text-sm outline-none transition-colors hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

export function Status({
  state,
  attention,
  count,
}: {
  state: Project["state"] | Conversation["status"];
  attention?: number;
  count?: number;
}) {
  const gt = useGT();
  switch (state) {
    case "input":
      return <Badge variant="warning">{gt`Needs input`}</Badge>;
    case "approval":
      return <Badge variant="warning">{gt`Approval required`}</Badge>;
    case "attention":
      return <Badge variant="warning">{gt`Needs attention (${{ count: attention ?? 0 }})`}</Badge>;
    case "offline":
      return <Badge variant="secondary">{gt`Offline`}</Badge>;
    case "loading":
      return <Badge variant="secondary">{gt`Connecting…`}</Badge>;
    case "working":
      return <Badge variant="info">{gt`Working`}</Badge>;
    case "failed":
      return <Badge variant="error">{gt`Failed`}</Badge>;
    case "blocked":
      return <Badge variant="warning">{gt`Blocked`}</Badge>;
    case "queued":
      return <Badge variant="secondary">{gt`Queued`}</Badge>;
    case "ready":
      return <Badge variant="secondary">{gt`Ready`}</Badge>;
    case "finished":
      return <Badge variant="secondary">{gt`Finished`}</Badge>;
    case "completed":
      return null;
    case "idle":
      return count === undefined ? null : count === 0 ? (
        <span className="text-xs text-muted-foreground">
          <T>Idle</T>
        </span>
      ) : (
        <span className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
          <MessageSquareIcon className="size-3.5" />
          <span className="sr-only">
            <T>Open threads</T>
          </span>{" "}
          {count}
        </span>
      );
  }
}

export function ThreadRow({ thread }: { thread: Conversation }) {
  return (
    <Link
      className={rowClass + " min-h-12"}
      to="/$environmentId/$threadId"
      params={buildThreadRouteParams(thread.ref)}
    >
      <MessageSquareIcon className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1 @min-[600px]:contents">
        <div className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">{thread.title}</div>
        {thread.branch && (
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground @min-[600px]:order-1 @min-[600px]:w-24">
            <GitBranchIcon className="size-3 shrink-0" />
            <span className="truncate">{thread.branch}</span>
          </div>
        )}
      </div>
      <Status state={thread.status} />
      <ChevronRightIcon className="order-2 size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function ProjectRow({ group, duplicate }: { group: ProjectGroup; duplicate: boolean }) {
  const { machine, title, target, copies } = group;
  const { ref } = target;
  const representative = copies[0]!.details;
  const extra = duplicate ? (repositoryKey(representative) ?? representative.workspaceRoot) : null;
  return (
    <Link
      className={rowClass}
      to="/cockpit"
      search={{ env: ref.environmentId, project: ref.projectId }}
    >
      <ProjectFavicon
        project={representative}
        fallbackProjects={copies.slice(1).map((copy) => copy.details)}
        className="size-6 shrink-0"
        defer
      />
      <div className="min-w-0 flex-1">
        <div className="font-medium [overflow-wrap:anywhere]">{title}</div>
        {(machine || extra) && (
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {machine && <MonitorIcon className="size-3 shrink-0" />}
            <span className="[overflow-wrap:anywhere]">
              {[machine, extra].filter(Boolean).join(" · ")}
            </span>
          </div>
        )}
      </div>
      <Status state={group.state} attention={group.attention} count={group.threadCount} />
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

export function Checkouts({ group }: { group: ProjectGroup }) {
  const gt = useGT();
  const { copies, target } = group;
  const ambiguous = (copy: Project) =>
    copies.some(
      (other) =>
        other !== copy &&
        other.machine.label === copy.machine.label &&
        other.details.workspaceRoot === copy.details.workspaceRoot,
    );
  const location = (
    <span className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
      <MonitorIcon className="size-3.5 shrink-0" />
      <span className="[overflow-wrap:anywhere]">
        {target.machine.label} · {target.details.workspaceRoot}
        {ambiguous(target) && <> · {scopedProjectKey(target.ref)}</>}
      </span>
      {target.machine.readOnly && (
        <Badge variant="secondary">
          <T>Read only</T>
        </Badge>
      )}
    </span>
  );
  if (copies.length === 1) return <div className="mt-1">{location}</div>;
  const attention = copies
    .filter((copy) => copy !== target && copy.attention > 0)
    .map((copy) =>
      ambiguous(copy)
        ? copy.machine.label + " · " + scopedProjectKey(copy.ref)
        : copy.machine.label,
    );
  return (
    <details className="group">
      <summary className="flex min-h-10 cursor-pointer list-none flex-wrap items-center gap-x-2 gap-y-1 py-1 text-sm max-sm:min-h-11 [&::-webkit-details-marker]:hidden">
        {location}
        <span className="inline-flex items-center gap-1 text-xs">
          {gt`Environments (${{ count: copies.length }})`}
          <ChevronRightIcon className="size-4 group-open:rotate-90" />
        </span>
        {attention.length > 0 && (
          <span className="text-xs text-warning-foreground [overflow-wrap:anywhere]">{gt`Needs attention · ${{ names: attention.join(", ") }}`}</span>
        )}
      </summary>
      <nav aria-label={gt`Environments`} className="divide-y border-t">
        {copies.map((copy) => {
          const { ref, machine, details } = copy;
          const selected = copy === target;
          return (
            <Link
              key={scopedProjectKey(ref)}
              className={rowClass + (selected ? " bg-accent" : "")}
              to="/cockpit"
              search={{ env: ref.environmentId, project: ref.projectId }}
              aria-current={selected ? "page" : undefined}
            >
              <ProjectFavicon project={details} className="size-5 shrink-0" defer />
              <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                <div className="flex flex-wrap items-center gap-2 font-medium">
                  {machine.label}
                  {machine.readOnly && (
                    <Badge variant="secondary">
                      <T>Read only</T>
                    </Badge>
                  )}
                </div>
                <div className="mt-0.5 text-xs text-muted-foreground">
                  {details.title !== group.title && <>{details.title} · </>}
                  {details.workspaceRoot}
                  {ambiguous(copy) && <> · {scopedProjectKey(ref)}</>}
                </div>
              </div>
              <Status state={copy.state} attention={copy.attention} count={copy.threads.length} />
              {selected ? (
                <CheckIcon className="size-4 shrink-0" />
              ) : (
                <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
              )}
            </Link>
          );
        })}
      </nav>
    </details>
  );
}
