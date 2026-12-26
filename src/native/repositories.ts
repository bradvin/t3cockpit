import { deriveProjectGroupLabel } from "@t3tools/client-runtime/state/project-grouping";
import { repositoryGroupingKeyOf, type OrchestrationProjectShell } from "@t3tools/contracts";
import type { ProjectFaviconProject } from "~/components/ProjectFavicon";

export type ProjectDetails = ProjectFaviconProject &
  Pick<OrchestrationProjectShell, "repositoryIdentity" | "hasCustomTitle">;

// Use the same origin identity as T3, but never its path-only fallback or sidebar preferences.
export function repositoryKey(project: ProjectDetails) {
  const identity = project.repositoryIdentity;
  if (!identity) return null;
  const key = repositoryGroupingKeyOf(identity);
  // Local paths, placeholders and raw URLs cannot identify a shared repository.
  if (!key.includes("/") || /[\s\0@\\]|^[/~.]|:\/\/|^[a-z]:\//i.test(key)) return null;
  return key.toLowerCase();
}

export function describeGroup(members: readonly ProjectDetails[]) {
  const representative = members[0]!;
  if (members.length === 1 || !representative.repositoryIdentity) return representative.title;
  return deriveProjectGroupLabel({
    groupKey: repositoryGroupingKeyOf(representative.repositoryIdentity),
    representative,
    members,
  });
}

// Use the checkout's own origin even when T3 resolves a fork's upstream for reviews.
// A remote URL can be SSH or contain credentials. Only link normalized repository names.
export function githubRepository(project: ProjectDetails) {
  const identity = project.repositoryIdentity;
  if (!identity) return null;
  const key = repositoryGroupingKeyOf(identity);
  const match = /^([a-z0-9.-]+)\/([\w.-]+)\/([\w.-]+)$/i.exec(key);
  if (!match) return null;
  const [, host, owner, name] = match;
  if (host?.toLowerCase() !== "github.com" && (identity.origin || identity.provider !== "github"))
    return null;
  if ([owner, name].some((part) => part === "." || part === "..")) return null;
  return { label: owner + "/" + name, url: "https://" + key };
}
