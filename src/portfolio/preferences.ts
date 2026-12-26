import { sidebarSortModes } from "./sidebarSort";
import * as Schema from "effect/Schema";
import { useLocalStorage } from "~/hooks/useLocalStorage";
import type { ProjectSource } from "./projects";

// Device preferences only. A saved selection never authorizes work.
export function copyKey({ ref, details }: Pick<ProjectSource, "ref" | "details">) {
  return JSON.stringify([
    ref.environmentId,
    ref.projectId,
    details.workspaceRoot,
    details.repositoryIdentity?.canonicalKey,
  ]);
}
export function useCockpitMode() {
  return useLocalStorage("t3cockpit:sidebar:v1", false, Schema.Boolean);
}
const starKeys = Schema.Array(Schema.String);
export function useStars() {
  return useLocalStorage("t3cockpit:stars:v1", [], starKeys);
}
export function toggle(keys: readonly string[], key: string) {
  return keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key];
}

const sidebarSort = Schema.Struct({
  mode: Schema.Literals(sidebarSortModes),
  order: Schema.Array(Schema.String),
});
export function useSidebarSort() {
  return useLocalStorage("t3cockpit:project-sort:v1", { mode: "priority", order: [] }, sidebarSort);
}
