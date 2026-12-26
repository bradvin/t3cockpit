import { Link } from "@tanstack/react-router";
import { scopedProjectKey } from "@t3tools/client-runtime/environment";
import { T, useGT } from "gt-react";
import {
  CheckIcon,
  ChevronRightIcon,
  ArrowUpRightIcon,
  CircleDotIcon,
  FolderIcon,
  MessageSquareIcon,
  MonitorIcon,
} from "lucide-react";
import { ProjectFavicon } from "~/components/ProjectFavicon";
import { Badge } from "~/components/ui/badge";
import { ThreadDetailsControl } from "~/components/chat/ThreadDetailsControl";
import { THREAD_DETAILS_PANEL_ICON_CLASS } from "~/components/chat/threadDetailsPanelStyles";
import { ActivityRow } from "./ActivityRow";
import { GitHubIcon } from "~/components/Icons";
import { PullRequestGlyph } from "~/components/pullRequest/pullRequestIcons";
import { githubRepository, repositoryKey } from "../native/repositories";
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

function ambiguous(group: ProjectGroup, copy: Project) {
  return group.copies.some(
    (other) =>
      other !== copy &&
      other.machine.label === copy.machine.label &&
      other.details.workspaceRoot === copy.details.workspaceRoot,
  );
}

export function CheckoutLocation({ group }: { group: ProjectGroup }) {
  const gt = useGT();
  const { copies, target } = group;
  const attention = copies
    .filter((copy) => copy !== target && copy.attention > 0)
    .map((copy) =>
      ambiguous(group, copy)
        ? copy.machine.label + " · " + scopedProjectKey(copy.ref)
        : copy.machine.label,
    );
  return (
    <div className="mt-2 space-y-1 text-sm text-muted-foreground">
      <div className="flex items-center gap-2">
        <MonitorIcon aria-hidden className="size-3.5 shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {target.machine.label}
          {ambiguous(group, target) && <> · {scopedProjectKey(target.ref)}</>}
        </span>
        {target.machine.readOnly && (
          <Badge variant="secondary">
            <T>Read only</T>
          </Badge>
        )}
      </div>
      <div className="flex items-start gap-2">
        <FolderIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{target.details.workspaceRoot}</span>
      </div>
      {attention.length > 0 && (
        <p className="text-xs text-warning-foreground [overflow-wrap:anywhere]">{gt`Needs attention · ${{ names: attention.join(", ") }}`}</p>
      )}
    </div>
  );
}

export function ProjectLinks({ group }: { group: ProjectGroup }) {
  const gt = useGT();
  const { copies, target } = group;
  const repo = githubRepository(target.details);
  return (
    <>
      {repo &&
        [
          { label: repo.label, href: repo.url, Icon: GitHubIcon },
          { label: gt`Issues`, href: repo.url + "/issues", Icon: CircleDotIcon },
          {
            label: gt`Pull requests`,
            href: repo.url + "/pulls",
            Icon: PullRequestGlyph.pullRequest,
          },
        ].map(({ label, href, Icon }) => (
          <ThreadDetailsControl
            key={href}
            render={<a href={href} target="_blank" rel="noopener noreferrer" />}
            multiline
            className="max-sm:min-h-11"
          >
            <Icon aria-hidden className={THREAD_DETAILS_PANEL_ICON_CLASS} />
            <span className="min-w-0 whitespace-normal [overflow-wrap:anywhere]">{label}</span>
            <ArrowUpRightIcon aria-hidden className="ml-auto size-3.5 text-muted-foreground" />
          </ThreadDetailsControl>
        ))}
      <ActivityRow
        title={gt`Environments`}
        icon={MonitorIcon}
        status={copies.length}
        keepMounted={false}
      >
        <nav aria-label={gt`Environments`} className="space-y-1">
          {copies.map((copy) => {
            const { ref, machine, details } = copy;
            const selected = copy === target;
            return (
              <ThreadDetailsControl
                key={scopedProjectKey(ref)}
                multiline
                className="whitespace-normal aria-[current=page]:bg-accent"
                render={
                  <Link
                    to="/cockpit"
                    search={{ env: ref.environmentId, project: ref.projectId }}
                    aria-current={selected ? "page" : undefined}
                  />
                }
              >
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="flex flex-wrap items-center gap-1.5">
                    {machine.label}
                    {machine.readOnly && (
                      <Badge variant="secondary">
                        <T>Read only</T>
                      </Badge>
                    )}
                  </span>
                  <span className="mt-0.5 block text-xs font-normal text-muted-foreground">
                    {details.title !== group.title && <>{details.title} · </>}
                    {details.workspaceRoot}
                    {ambiguous(group, copy) && <> · {scopedProjectKey(ref)}</>}
                  </span>
                  <Status
                    state={copy.state}
                    attention={copy.attention}
                    count={copy.threads.length}
                  />
                </span>
                {selected && <CheckIcon aria-hidden className="size-4 shrink-0" />}
              </ThreadDetailsControl>
            );
          })}
        </nav>
      </ActivityRow>
    </>
  );
}
