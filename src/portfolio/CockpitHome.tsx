import { Tracked } from "../work/Tracked";
import { ProjectTools } from "../work/Actions";
import { ProjectDrafts } from "./ProjectDrafts";
import { InboxFeed } from "./InboxFeed";
import { Inbox } from "../work/Inbox";
import { Link } from "@tanstack/react-router";
import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import { T, useGT } from "gt-react";
import { InboxIcon, StarIcon } from "lucide-react";
import { copyKey, toggle, useStars } from "./preferences";
import { useState, type ReactNode } from "react";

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
import { AllSchedules, ThreadSchedules } from "../brief/ThreadSchedules";
import { BriefPanel, useProjectBrief } from "../brief/BriefPanel";
import {
  groupProjects,
  projectView,
  type CockpitSearch,
  type Inventory,
  type ProjectGroup,
  type Project,
  type Conversation,
} from "./projects";
import { Checkouts, ProjectRow, ThreadRow } from "./ProjectRows";

function Notice({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="py-6 text-sm text-muted-foreground">
      {children}
    </p>
  );
}

function Overview({
  list,
  inventory,
  groups,
}: {
  list: boolean;
  inventory: Inventory;
  groups: readonly ProjectGroup[];
}) {
  const [stars] = useStars();
  const [filter, setFilter] = useState("all");
  const shown =
    filter === "stars"
      ? groupProjects(inventory.projects, {}, true, (copy) => stars.includes(copyKey(copy))).groups
      : filter === "attention"
        ? groups.filter((group) => group.attention > 0)
        : groups;
  const { peers } = inventory;
  const titles = new Set<string>();
  const duplicates = new Set<string>();
  for (const group of groups) {
    if (titles.has(group.title)) duplicates.add(group.title);
    titles.add(group.title);
  }
  const gt = useGT();
  // T3 can finish bootstrapping while a remote without a cached project list is reconnecting.
  const machines = [...inventory.machines.values()];
  const offline = machines
    .filter((machine) => machine.state === "offline")
    .map((machine) => machine.label);
  const connecting = machines
    .filter((machine) => machine.state === "loading")
    .map((machine) => machine.label);
  const needsConnection =
    offline.length > 0 ||
    connecting.length > 0 ||
    peers?.incomplete ||
    (peers?.linkedOnly.length ?? 0) > 0 ||
    groups.length === 0;
  return (
    <>
      {!list ? (
        <InboxFeed inventory={inventory} />
      ) : (
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight">
            <T>Projects</T>
          </h1>
          {inventory.ready && <Badge variant="secondary">{groups.length}</Badge>}
          <Link
            to="/cockpit"
            search={{}}
            className="ml-auto flex items-center gap-1.5 rounded-md border px-3 py-2 text-sm hover:bg-accent max-sm:min-h-11"
          >
            <InboxIcon className="size-4" />
            <T>Inbox</T>
          </Link>
        </div>
      )}
      {!inventory.ready && (
        <Notice>
          <T>Loading projects…</T>
        </Notice>
      )}
      {inventory.ready && groups.length === 0 && (
        <Notice>
          <T>No projects available. Connect an environment or open a project in T3 Code.</T>
        </Notice>
      )}
      {list && groups.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1" role="group" aria-label={gt`Project filters`}>
          {(
            [
              ["all", gt`All`],
              ["attention", gt`Needs attention`],
              ["stars", gt`Starred`],
            ] as const
          ).map(([key, text]) => (
            <button
              key={key}
              type="button"
              className="rounded-md px-3 py-1.5 text-sm text-muted-foreground hover:bg-accent aria-pressed:bg-info/15 aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:ring-1 aria-pressed:ring-inset aria-pressed:ring-info/30 max-sm:min-h-10"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
            >
              {text}
            </button>
          ))}
        </div>
      )}
      {list && groups.length > 0 && !shown.length && (
        <Notice>
          <T>No projects match this filter.</T>
        </Notice>
      )}
      {list && shown.length > 0 && (
        <ul className="mt-5 divide-y border-y">
          {shown.map((group) => (
            <li key={group.key}>
              <ProjectRow group={group} duplicate={duplicates.has(group.title)} />
            </li>
          ))}
        </ul>
      )}
      <div className="mt-5 space-y-2 text-xs leading-relaxed text-muted-foreground">
        {offline.length > 0 && <p>{gt`Offline · ${{ names: offline.join(", ") }}`}</p>}
        {connecting.length > 0 && <p>{gt`Connecting · ${{ names: connecting.join(", ") }}`}</p>}
        {peers?.loading && (
          <p>
            <T>Checking linked environments…</T>
          </p>
        )}
        {peers?.incomplete && (
          <p>
            <T>Some linked environments could not be checked.</T>
          </p>
        )}
        {peers && peers.linkedOnly.length > 0 && (
          <p>
            {gt`Linked only · ${{ names: peers.linkedOnly.join(", ") }}. Connect directly to see their projects.`}
          </p>
        )}
        {needsConnection && (
          <Link
            className="inline-block text-foreground underline underline-offset-4"
            to="/settings/connections"
          >
            <T>Manage connections</T>
          </Link>
        )}
      </div>
    </>
  );
}

function ProjectBody({
  project,
  threads,
  inventory,
}: {
  project: Project;
  threads: readonly Conversation[];
  inventory: Inventory;
}) {
  const gt = useGT();
  const selection = useProjectBrief(project, threads);
  return (
    <div className="mt-5 grid items-start gap-7 border-t pt-5 @min-[900px]:grid-cols-[minmax(0,1fr)_19rem] @min-[900px]:gap-10">
      <div className="min-w-0 space-y-7">
        <BriefPanel selection={selection} />
        <ProjectDrafts project={project.ref} />
        <section>
          <h2 className="flex items-center gap-2 text-sm font-semibold">
            <T>Open threads</T>
            <span className="text-xs font-normal text-muted-foreground">{threads.length}</span>
          </h2>
          {threads.length === 0 ? (
            <Notice>
              <T>No open threads in this project.</T>
            </Notice>
          ) : (
            <ul className="mt-2 divide-y border-y">
              {threads.map((thread) => (
                <li key={scopedThreadKey(thread.ref)}>
                  <ThreadRow thread={thread} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
      <aside
        aria-label={gt`Project activity`}
        className="min-w-0 divide-y text-sm @min-[900px]:border-l @min-[900px]:pl-6"
      >
        <h2 className="flex min-h-10 items-center pb-2 font-semibold">
          <T>Project activity</T>
        </h2>
        <Tracked project={project} />
        {selection.source && selection.brief ? (
          <ThreadSchedules
            key={selection.source.ref.threadId}
            project={project.ref}
            threadId={selection.source.ref.threadId}
          />
        ) : (
          <AllSchedules project={project.ref} />
        )}
        <Inbox inventory={inventory} project={project} />
      </aside>
    </div>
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
  const [stars, setStars] = useStars();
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
                search={view.kind === "project" ? { ...search, list: true } : {}}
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
                  {view.kind === "project" ? view.group.title : <T>Project</T>}
                </span>
              </WorkspaceBreadcrumbItem>
            </>
          )}
        </WorkspaceBreadcrumb>
      </WorkspacePageHeader>
      <div
        key={JSON.stringify(search)}
        className="@container scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto"
      >
        <div
          className={
            view.kind === "project"
              ? "max-w-[74rem] px-4 py-5 @min-[600px]:px-7 @min-[600px]:py-7"
              : "mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10"
          }
        >
          {view.kind === "overview" && (
            <Overview list={!!search.list} inventory={inventory} groups={view.groups} />
          )}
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
              <div className="flex flex-wrap items-center justify-between gap-x-4">
                <div className="flex min-w-0 items-center gap-2">
                  <h1 className="min-w-0 break-words text-xl font-semibold tracking-tight">
                    {view.group.title}
                  </h1>
                  <button
                    type="button"
                    aria-label={gt`Star this checkout`}
                    aria-pressed={stars.includes(copyKey(view.project))}
                    onClick={() => setStars((keys) => toggle(keys, copyKey(view.project)))}
                    className="group rounded-md p-2 hover:bg-accent"
                  >
                    <StarIcon className="size-4 group-aria-pressed:fill-current group-aria-pressed:text-warning-foreground" />
                  </button>
                </div>
                {view.project.machine.state === "live" && <ProjectTools project={view.project} />}
              </div>
              <Checkouts group={view.group} />
              {view.project.machine.state === "loading" ? (
                <Notice>
                  <T>Loading project…</T>
                </Notice>
              ) : view.project.machine.state === "offline" ? (
                <Notice>{gt`${{ machine: view.project.machine.label }} is offline. Threads will appear when it reconnects.`}</Notice>
              ) : (
                <ProjectBody
                  key={copyKey(view.project)}
                  project={view.project}
                  threads={view.threads}
                  inventory={inventory}
                />
              )}
            </>
          )}
        </div>
      </div>
    </SidebarInset>
  );
}
