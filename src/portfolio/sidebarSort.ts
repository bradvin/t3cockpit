import type { ProjectGroup } from "./projects";

export const sidebarSortModes = ["priority", "az", "za", "recent", "manual"] as const;
export type SidebarSortMode = (typeof sidebarSortModes)[number];

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

function latestActivity(group: ProjectGroup) {
  let latest = "";
  for (const copy of group.copies) {
    for (const thread of copy.threads) {
      if (thread.updatedAt > latest) latest = thread.updatedAt;
    }
  }
  return latest;
}

// groupProjects already puts the most urgent projects first. Keep that order for
// ties in activity, without changing the selected checkout within a group.
export function sortSidebarProjects(
  groups: ProjectGroup[],
  mode: SidebarSortMode,
  order: readonly string[],
) {
  switch (mode) {
    case "priority":
      return groups;
    case "recent": {
      const activity = new Map(groups.map((group) => [group.key, latestActivity(group)]));
      return groups.toSorted((a, b) => activity.get(b.key)!.localeCompare(activity.get(a.key)!));
    }
    case "manual": {
      const position = new Map(order.map((key, index) => [key, index]));
      return groups.toSorted(
        (a, b) =>
          (position.get(a.key) ?? order.length) - (position.get(b.key) ?? order.length) ||
          collator.compare(a.title, b.title) ||
          a.key.localeCompare(b.key),
      );
    }
    case "az":
    case "za":
      return groups.toSorted(
        (a, b) =>
          (mode === "az" ? 1 : -1) * collator.compare(a.title, b.title) ||
          a.key.localeCompare(b.key),
      );
  }
}

// Reorder only visible slots. Unstarred and disconnected projects keep
// their place, and projects first seen since the last edit are appended.
export function reorderSidebarProjects(
  saved: readonly string[],
  visible: readonly string[],
  from: string,
  to: string,
) {
  const start = visible.indexOf(from);
  const end = visible.indexOf(to);
  if (start < 0 || end < 0 || start === end) return saved;
  const moved = [...visible];
  moved.splice(start, 1);
  moved.splice(end, 0, from);
  const slots = new Set(visible);
  let next = 0;
  return [...new Set([...saved, ...visible])].map((key) => (slots.has(key) ? moved[next++]! : key));
}
