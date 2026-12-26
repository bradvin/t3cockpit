import { Tracked } from "../work/Tracked";
import { DraftButton } from "../work/Actions";
import { ProjectDrafts } from "./ProjectDrafts";
import { InboxFeed } from "./InboxFeed";
import { Inbox } from "../work/Inbox";
import { Link } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { InboxIcon, SearchIcon, StarIcon } from "lucide-react";
import { copyKey, toggle, useStars } from "./preferences";
import { useRef, useState, type ReactNode, type RefObject } from "react";

import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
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
  type Conversation,
} from "./projects";
import { ThreadDetailsSection } from "~/components/chat/ThreadDetailsSection";
import { CheckoutLocation, ProjectLinks, ProjectRow } from "./ProjectRows";
import { ProjectCanvas } from "./ProjectCanvas";
import { OpenThreads } from "./OpenThreads";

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
  const [stars, setStars] = useStars();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const term = query.trim().toLowerCase();
  const starred = new Set(stars);
  const matching = term
    ? groups.flatMap((group) =>
        group.title.toLowerCase().includes(term)
          ? group.copies
          : group.copies.filter((copy) =>
              [copy.details.title, copy.machine.label, copy.details.workspaceRoot].some((value) =>
                value.toLowerCase().includes(term),
              ),
            ),
      )
    : inventory.projects;
  const results =
    term || filter === "stars"
      ? groupProjects(
          matching,
          {},
          filter === "stars",
          (copy) => filter === "stars" && starred.has(copyKey(copy)),
        ).groups
      : groups;
  const shown = filter === "attention" ? results.filter((group) => group.attention > 0) : results;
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
        <label className="mt-5 flex items-center gap-2 rounded-lg border bg-background px-3 text-muted-foreground focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring">
          <SearchIcon aria-hidden className="size-4" />
          <input
            type="search"
            aria-label={gt`Search projects`}
            placeholder={gt`Search projects, machines or paths`}
            className="h-10 min-w-0 flex-1 text-sm text-foreground outline-none"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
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
        <Notice>{term ? gt`No matching projects` : gt`No projects match this filter.`}</Notice>
      )}
      {list && shown.length > 0 && (
        <ul className="mt-5 divide-y border-y">
          {shown.map((group) => {
            const copy = group.copies.find((item) => starred.has(copyKey(item))) ?? group.target;
            const key = copyKey(copy);
            const name = group.title + " · " + copy.machine.label;
            const label = gt`Star ${{ project: name }}`;
            return (
              <li key={group.key} className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                  <ProjectRow group={group} duplicate={duplicates.has(group.title)} />
                </div>
                <SharedTooltipTrigger
                  label={label}
                  render={
                    <button
                      type="button"
                      aria-label={label}
                      aria-pressed={starred.has(key)}
                      onClick={() => setStars((keys) => toggle(keys, key))}
                      className="group flex size-10 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring"
                    />
                  }
                >
                  <StarIcon
                    aria-hidden
                    className="size-4 group-aria-pressed:fill-current group-aria-pressed:text-warning-foreground"
                  />
                </SharedTooltipTrigger>
              </li>
            );
          })}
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
  titlebarRef,
  group,
  threads,
  inventory,
}: {
  titlebarRef: RefObject<HTMLDivElement | null>;
  group: ProjectGroup;
  threads: readonly Conversation[];
  inventory: Inventory;
}) {
  const gt = useGT();
  const project = group.target;
  const [stars, setStars] = useStars();
  const selection = useProjectBrief(project, threads);
  // The activity card moves between an inline panel and a portal as the window resizes.
  const [workBrief, setWorkBrief] = useState("");
  const activity = (
    <>
      <ThreadDetailsSection
        headingId="project-links-heading"
        title={gt`Project`}
        showHeading={false}
        separated={false}
      >
        <ProjectLinks group={group} />
      </ThreadDetailsSection>
      {project.machine.state === "live" && (
        <ThreadDetailsSection headingId="project-activity-heading" title={gt`Project activity`}>
          <Tracked project={project} value={workBrief} setValue={setWorkBrief} />
          {project.machine.canReadBriefs && (!selection.choice || selection.brief) ? (
            <ThreadSchedules
              key={selection.source?.ref.threadId ?? "project"}
              project={project.ref}
              threadId={selection.brief ? selection.source?.ref.threadId : undefined}
            />
          ) : (
            <AllSchedules project={project.ref} />
          )}
          <Inbox inventory={inventory} project={project} />
        </ThreadDetailsSection>
      )}
    </>
  );
  return (
    <ProjectCanvas titlebarRef={titlebarRef} activity={activity}>
      <div className="flex items-center gap-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <h1 className="min-w-0 break-words text-xl font-semibold tracking-tight">
            {group.title}
          </h1>
          <button
            type="button"
            aria-label={gt`Star this checkout`}
            aria-pressed={stars.includes(copyKey(project))}
            onClick={() => setStars((keys) => toggle(keys, copyKey(project)))}
            className="group rounded-md p-2 hover:bg-accent"
          >
            <StarIcon className="size-4 group-aria-pressed:fill-current group-aria-pressed:text-warning-foreground" />
          </button>
        </div>
        {project.machine.state === "live" && <DraftButton project={project} primary />}
      </div>
      <CheckoutLocation group={group} />
      {project.machine.state === "loading" ? (
        <Notice>
          <T>Loading project…</T>
        </Notice>
      ) : project.machine.state === "offline" ? (
        <Notice>{gt`${{ machine: project.machine.label }} is offline. Threads will appear when it reconnects.`}</Notice>
      ) : (
        <div className="mt-5 min-w-0 space-y-7 border-t pt-5">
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
              <OpenThreads project={project} threads={threads} />
            )}
          </section>
        </div>
      )}
    </ProjectCanvas>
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
  const titlebarRef = useRef<HTMLDivElement>(null);
  return (
    <SidebarInset {...workspaceAreaProps("cockpit", 1)} className="h-dvh min-h-0 overflow-hidden">
      <div ref={titlebarRef} className="shrink-0">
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
          {view.kind === "project" && (
            <span aria-hidden className="w-(--workspace-titlebar-control-size) shrink-0" />
          )}
        </WorkspacePageHeader>
      </div>
      {view.kind === "project" ? (
        <ProjectBody
          key={copyKey(view.project)}
          titlebarRef={titlebarRef}
          group={view.group}
          threads={view.threads}
          inventory={inventory}
        />
      ) : (
        <div
          key={JSON.stringify(search)}
          className="@container scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto"
        >
          <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8 sm:py-10">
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
          </div>
        </div>
      )}
    </SidebarInset>
  );
}
