import { useComposerDraftStore } from "~/composerDraftStore";
import { inboxItems } from "./inboxItems";
import { useThreadRouteTarget } from "~/hooks/useThreadRouteTarget";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { FolderIcon, GaugeIcon, InboxIcon } from "lucide-react";
import { useSidebarMobile } from "~/components/ui/sidebar";
import { Switch } from "~/components/ui/switch";
import { ProjectFavicon } from "~/components/ProjectFavicon";
import { cn } from "~/lib/utils";
import { useCockpit } from "../native/useCockpit";
import {
  cockpitSearch,
  groupProjects,
  type Inventory,
  type Project,
  type ProjectGroup,
} from "./projects";
import { ManualProjectList, SidebarProjectSort } from "./SidebarProjectSort";
import { reorderSidebarProjects, sortSidebarProjects } from "./sidebarSort";
import { copyKey, useCockpitMode, useSidebarSort, useStars } from "./preferences";

export function CockpitNavigation() {
  const [enabled, setEnabled] = useCockpitMode();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const active = useLocation({ select: (loc) => /^\/cockpit\/?$/.test(loc.pathname) });
  const navigate = useNavigate();
  const gt = useGT();
  const close = () => {
    if (isMobile) setOpenMobile(false);
  };
  return (
    <div className="flex h-10 shrink-0 items-center gap-2 rounded-md px-2 text-sm font-medium text-sidebar-foreground">
      <Link
        to="/cockpit"
        search={{}}
        activeOptions={{ exact: true }}
        onClick={() => {
          setEnabled(true);
          close();
        }}
        className="flex flex-1 items-center gap-2 hover:underline"
      >
        <GaugeIcon aria-hidden className="size-4 text-info-foreground" />
        <T>Cockpit</T>
      </Link>
      <Switch
        aria-label={gt`Cockpit view`}
        checked={enabled}
        onCheckedChange={(next) => {
          setEnabled(next);
          if (next && !active) {
            void navigate({ to: "/cockpit", search: {} });
          }
          if (!next && active) {
            void navigate({ to: "/" });
          }
        }}
      />
    </div>
  );
}

function StateLabel({ state, count }: { state: Project["state"]; count: number }) {
  const gt = useGT();
  const labels = {
    attention: gt`Needs attention`,
    working: gt`Working`,
    idle: gt`Idle`,
    offline: gt`Offline`,
    loading: gt`Syncing`,
    failed: gt`Failed`,
    ready: gt`Ready`,
    finished: gt`Finished`,
    blocked: gt`Blocked`,
    queued: gt`Queued`,
  };
  return (
    <span
      className={cn(
        "flex shrink-0 items-center gap-1.5 text-xs tabular-nums text-muted-foreground",
        state === "working" && "text-info-foreground",
        state === "attention" && "text-warning-foreground",
        state === "failed" && "text-destructive",
      )}
    >
      <span className="size-1.5 rounded-full bg-current" />
      {labels[state]}
      {count > 1 && " " + count}
    </span>
  );
}
export function CockpitProjects({ inventory }: { inventory: Inventory }) {
  const gt = useGT();
  const { isMobile, setOpenMobile } = useSidebarMobile();
  const loc = useLocation();
  const target = useThreadRouteTarget();
  const draft = useComposerDraftStore((store) =>
    target?.kind === "draft" ? store.draftThreadsByThreadKey[target.draftId] : undefined,
  );
  const active =
    target?.kind === "server"
      ? inventory.projects.find(
          (p) =>
            p.ref.environmentId === target.threadRef.environmentId &&
            p.threads.some((t) => t.ref.threadId === target.threadRef.threadId),
        )?.ref
      : draft;
  const onCockpit = /^\/cockpit\/?$/.test(loc.pathname);
  const search = cockpitSearch(
    onCockpit ? loc.search : active ? { env: active.environmentId, project: active.projectId } : {},
  );
  const inboxSelected = onCockpit && !search.list && search.project === undefined;
  const inboxCount = inventory.ready ? inboxItems(inventory).length : null;
  const [stars] = useStars();
  const [sort, setSort] = useSidebarSort();
  const starredCopies = new Set(stars);
  const { groups } = groupProjects(
    inventory.projects.filter((copy) => starredCopies.has(copyKey(copy))),
    search,
  );
  const visible = sortSidebarProjects(groups, sort.mode, sort.order);
  const projectLink = (group: ProjectGroup) => {
    const { ref } = group.target;
    const selected =
      !search.list && search.env === ref.environmentId && search.project === ref.projectId;
    return (
      <Link
        key={group.key}
        to="/cockpit"
        search={{ env: ref.environmentId, project: ref.projectId }}
        activeOptions={{ exact: true }}
        aria-current={selected ? "page" : undefined}
        title={group.title}
        className={cn(
          "flex min-h-12 min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-sidebar-row-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
          selected &&
            "bg-info/15 font-medium text-foreground ring-1 ring-inset ring-info/20 dark:bg-info/25",
        )}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
        }}
      >
        <ProjectFavicon project={group.target.details} className="size-4 shrink-0" defer />
        <div className="min-w-0 flex-1">
          <div className="truncate">{group.title}</div>
          {group.machine && (
            <div className="truncate text-xs text-muted-foreground">{group.machine}</div>
          )}
        </div>
        <StateLabel state={group.state} count={group.attention} />
      </Link>
    );
  };
  return (
    <nav aria-label={gt`Cockpit projects`} className="min-w-0 pb-3">
      <Link
        to="/cockpit"
        search={{}}
        activeOptions={{ exact: true }}
        className={cn(
          "mb-2 flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm font-medium hover:bg-sidebar-row-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
          inboxSelected &&
            "bg-info/15 text-foreground ring-1 ring-inset ring-info/20 dark:bg-info/25",
        )}
        onClick={() => {
          if (isMobile) setOpenMobile(false);
        }}
      >
        <InboxIcon aria-hidden className="size-4 shrink-0" />
        <T>Inbox</T>
        <span className="ml-auto rounded-full bg-muted px-2 text-xs leading-5 tabular-nums">
          {inboxCount ?? "…"}
        </span>
      </Link>
      <div className="mb-1 flex items-center gap-1.5 pr-1 pl-2 text-xs font-medium text-muted-foreground">
        <T>Projects</T>
        <span className="tabular-nums">{visible.length}</span>
        {visible.length > 0 && (
          <SidebarProjectSort
            mode={sort.mode}
            onChange={(mode) =>
              setSort({
                mode,
                order:
                  mode === "manual" && !sort.order.length
                    ? visible.map((group) => group.key)
                    : sort.order,
              })
            }
          />
        )}
      </div>
      {sort.mode === "manual" ? (
        <ManualProjectList
          groups={visible}
          onMove={(from, to) =>
            setSort({
              mode: "manual",
              order: reorderSidebarProjects(
                sort.order,
                visible.map((group) => group.key),
                from,
                to,
              ),
            })
          }
        >
          {projectLink}
        </ManualProjectList>
      ) : (
        visible.map(projectLink)
      )}
      {!visible.length && (
        <p className="px-2 py-3 text-sm leading-relaxed text-muted-foreground">
          {inventory.ready
            ? gt`No starred projects. Star a project to keep it here.`
            : gt`Loading projects…`}
        </p>
      )}
      {(inventory.ready || visible.length > 0) && (
        <Link
          to="/cockpit"
          search={{ list: true }}
          onClick={() => {
            if (isMobile) setOpenMobile(false);
          }}
          className={cn(
            "mt-2 flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm hover:bg-sidebar-row-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
            visible.length ? "text-muted-foreground" : "justify-center border font-medium",
          )}
        >
          <FolderIcon aria-hidden className="size-4 shrink-0" />
          <T>All projects</T>
        </Link>
      )}
    </nav>
  );
}
export function LiveCockpitProjects() {
  return <CockpitProjects inventory={useCockpit()} />;
}
