import { Link } from "@tanstack/react-router";
import { scopedProjectKey, scopedThreadKey } from "@t3tools/client-runtime/environment";
import { T, useGT } from "gt-react";
import { ChevronRightIcon, GitBranchIcon, MessageSquareIcon, MonitorIcon } from "lucide-react";
import type { ReactNode } from "react";

import { ProjectFavicon } from "~/components/ProjectFavicon";
import { Badge } from "~/components/ui/badge";
import { SidebarInset } from "~/components/ui/sidebar";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
} from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { workspaceAreaProps } from "~/lib/workspaceFocus";
import { buildThreadRouteParams } from "~/threadRoutes";
import {
  projectView,
  type CockpitSearch,
  type Conversation,
  type Inventory,
  type Project,
} from "./projects";

const rowClass =
  "flex min-w-0 items-center gap-3 rounded-lg px-3 py-3 text-sm outline-none hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring";

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="py-6 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function ProjectRow({ project }: { project: Project }) {
  const { machine, ref, details, attention, threads } = project;
  const gt = useGT();
  return (
    <Link
      className={rowClass}
      to="/cockpit"
      search={{ env: ref.environmentId, project: ref.projectId }}
    >
      <ProjectFavicon project={details} className="size-6 shrink-0" defer />
      <div className="min-w-0 flex-1">
        <div className="font-medium [overflow-wrap:anywhere]">{details.title}</div>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
          <MonitorIcon className="size-3 shrink-0" />
          <span className="[overflow-wrap:anywhere]">{machine.label}</span>
        </div>
      </div>
      {machine.state === "offline" ? (
        <Badge variant="secondary">
          <T>Offline</T>
        </Badge>
      ) : machine.state === "loading" ? (
        <Badge variant="secondary">
          <T>Connecting…</T>
        </Badge>
      ) : attention > 0 ? (
        <Badge variant="warning">{gt`Needs attention (${{ count: attention }})`}</Badge>
      ) : (
        <span className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
          <MessageSquareIcon className="size-3.5" />
          <span className="sr-only">
            <T>Open threads</T>
          </span>{" "}
          {threads.length}
        </span>
      )}
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

function ThreadRow({ thread }: { thread: Conversation }) {
  return (
    <Link
      className={rowClass}
      to="/$environmentId/$threadId"
      params={buildThreadRouteParams(thread.ref)}
    >
      <MessageSquareIcon className="size-4 shrink-0 text-muted-foreground" />
      <div className="min-w-0 flex-1">
        <div className="font-medium [overflow-wrap:anywhere]">{thread.title}</div>
        {thread.branch && (
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            <GitBranchIcon className="size-3 shrink-0" />
            <span className="truncate">{thread.branch}</span>
          </div>
        )}
      </div>
      {thread.status === "input" && (
        <Badge variant="warning">
          <T>Needs input</T>
        </Badge>
      )}
      {thread.status === "approval" && (
        <Badge variant="warning">
          <T>Approval required</T>
        </Badge>
      )}
      {thread.status === "working" && (
        <Badge variant="info">
          <T>Working</T>
        </Badge>
      )}
      {thread.status === "failed" && (
        <Badge variant="error">
          <T>Failed</T>
        </Badge>
      )}
      <ChevronRightIcon className="size-4 shrink-0 text-muted-foreground" />
    </Link>
  );
}

function Projects({ inventory }: { inventory: Inventory }) {
  const gt = useGT();
  const offline = [...inventory.machines.values()].filter((machine) => machine.state === "offline");
  return (
    <>
      <div className="flex items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight">
          <T>Projects</T>
        </h1>
        {inventory.ready && <Badge variant="secondary">{inventory.projects.length}</Badge>}
      </div>
      {!inventory.ready && (
        <Notice>
          <T>Loading projects…</T>
        </Notice>
      )}
      {offline.length > 0 && (
        <Notice>{gt`Offline environments · ${{ names: offline.map((machine) => machine.label).join(", ") }}`}</Notice>
      )}
      {inventory.ready && inventory.projects.length === 0 && (
        <Notice>
          <T>No projects available. Connect an environment or open a project in T3 Code.</T>
        </Notice>
      )}
      <ul className="mt-5 divide-y border-y">
        {inventory.projects.map((project) => (
          <li key={scopedProjectKey(project.ref)}>
            <ProjectRow project={project} />
          </li>
        ))}
      </ul>
    </>
  );
}

export function CockpitHome({
  inventory,
  search,
}: {
  inventory: Inventory;
  search: CockpitSearch;
}) {
  const gt = useGT();
  const view = projectView(inventory, search);
  return (
    <SidebarInset {...workspaceAreaProps("cockpit", 1)} className="h-dvh min-h-0 overflow-hidden">
      <WorkspacePageHeader electron={isElectron}>
        <WorkspaceBreadcrumb ariaLabel={gt`Cockpit navigation`}>
          <WorkspaceBreadcrumbItem current={view.kind === "overview"}>
            {view.kind === "overview" ? (
              <T>Cockpit</T>
            ) : (
              <Link
                className="hover:text-foreground [-webkit-app-region:no-drag]"
                to="/cockpit"
                search={{}}
              >
                <T>Cockpit</T>
              </Link>
            )}
          </WorkspaceBreadcrumbItem>
          {view.kind !== "overview" && (
            <>
              <WorkspaceBreadcrumbSeparator />
              <WorkspaceBreadcrumbItem current>
                <span className="truncate">
                  {view.kind === "project" ? view.project.details.title : <T>Project</T>}
                </span>
              </WorkspaceBreadcrumbItem>
            </>
          )}
        </WorkspaceBreadcrumb>
      </WorkspacePageHeader>
      <div
        key={JSON.stringify(search)}
        className="scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto"
      >
        <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
          {view.kind === "overview" && <Projects inventory={inventory} />}
          {view.kind === "loading" && (
            <Notice>
              <T>Loading project…</T>
            </Notice>
          )}
          {view.kind === "offline" && (
            <Notice>{gt`${{ machine: view.machine.label }} is offline. Threads will appear when it reconnects.`}</Notice>
          )}
          {view.kind === "missing" && (
            <Notice>
              <T>This project is unavailable in the selected environment.</T>
            </Notice>
          )}
          {view.kind === "project" && (
            <>
              <h1 className="break-words text-xl font-semibold tracking-tight">
                {view.project.details.title}
              </h1>
              <p className="mt-1 break-words text-sm text-muted-foreground">
                {view.project.machine.label}
              </p>
              <h2 className="mt-8 text-sm font-medium">
                <T>Open threads</T>
              </h2>
              {view.threads.length === 0 ? (
                <Notice>
                  <T>No open threads in this project.</T>
                </Notice>
              ) : (
                <ul className="mt-2 divide-y border-y">
                  {view.threads.map((thread) => (
                    <li key={scopedThreadKey(thread.ref)}>
                      <ThreadRow thread={thread} />
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </SidebarInset>
  );
}
