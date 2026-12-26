import { useComposerDraftStore } from "~/composerDraftStore";
import { inboxItems } from "./inboxItems";
import { useThreadRouteTarget } from "~/hooks/useThreadRouteTarget";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import { GaugeIcon, InboxIcon, SearchIcon, StarIcon } from "lucide-react";
import { useState } from "react";
import { useSidebarMobile } from "~/components/ui/sidebar";
import { Switch } from "~/components/ui/switch";
import { ProjectFavicon } from "~/components/ProjectFavicon";
import { cn } from "~/lib/utils";
import { useCockpit } from "../native/useCockpit";
import { cockpitSearch, groupProjects, type Inventory, type Project } from "./projects";
import { copyKey, useCockpitMode, useStars } from "./preferences";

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
  const [query, setQuery] = useState("");
  const [stars] = useStars();
  const { groups } = groupProjects(inventory.projects, search);
  const visible = groups.filter((group) =>
    [group.title, ...group.copies.map((copy) => copy.details.title)].some((title) =>
      title.toLowerCase().includes(query.trim().toLowerCase()),
    ),
  );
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
      <label className="mx-1 mb-3 flex items-center gap-2 rounded-lg border bg-background px-2 text-muted-foreground focus-within:ring-1 focus-within:ring-inset focus-within:ring-ring">
        <SearchIcon className="size-4" />
        <input
          type="search"
          aria-label={gt`Find project`}
          placeholder={gt`Find project`}
          className="h-8 min-w-0 flex-1 text-sm text-foreground outline-none"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </label>
      <div className="mb-1 flex items-center justify-between px-2 text-xs font-medium text-muted-foreground">
        <T>Projects</T>
        <span>{visible.length}</span>
      </div>
      {visible.map((group) => {
        const { ref } = group.target;
        const selected =
          !search.list && search.env === ref.environmentId && search.project === ref.projectId;
        const starred = group.copies.some((copy) => stars.includes(copyKey(copy)));
        return (
          <Link
            key={group.key}
            to="/cockpit"
            search={{ env: ref.environmentId, project: ref.projectId }}
            activeOptions={{ exact: true }}
            aria-current={selected ? "page" : undefined}
            title={group.title}
            className={cn(
              "flex min-h-12 items-center gap-2 rounded-lg px-2 py-2 text-sm hover:bg-sidebar-row-hover focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring",
              selected &&
                "bg-info/15 font-medium text-foreground ring-1 ring-inset ring-info/20 dark:bg-info/25",
            )}
            onClick={() => {
              if (isMobile) setOpenMobile(false);
            }}
          >
            <ProjectFavicon project={group.target.details} className="size-4 shrink-0" defer />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1">
                <span className="truncate">{group.title}</span>
                {starred && (
                  <StarIcon
                    className="size-3 shrink-0 fill-current text-warning-foreground"
                    aria-label={gt`Starred`}
                  />
                )}
              </div>
              {group.machine && (
                <div className="truncate text-xs text-muted-foreground">{group.machine}</div>
              )}
            </div>
            <StateLabel state={group.state} count={group.attention} />
          </Link>
        );
      })}
      {visible.length === 0 && (
        <p className="p-2 text-xs text-muted-foreground">
          {inventory.ready ? gt`No matching projects` : gt`Loading projects…`}
        </p>
      )}
    </nav>
  );
}
export function LiveCockpitProjects() {
  return <CockpitProjects inventory={useCockpit()} />;
}
