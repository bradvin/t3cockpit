import { useLocation } from "@tanstack/react-router";
import { isSidebarUtilityPage } from "~/components/sidebar/mainAppLocation";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { CockpitHome } from "./CockpitHome";
import { cockpitSearch, indexProjects, type Inventory, type Machine } from "./projects";

const laptop = EnvironmentId.make("laptop");
const studio = EnvironmentId.make("studio");
const projectId = ProjectId.make("shared");
const threadId = ThreadId.make("review");
const search = { env: studio, project: projectId };

function fixture(state: Machine["state"] = "live"): Inventory {
  const machines = new Map<string, Machine>([
    [laptop, { label: "Laptop", state: "live" }],
    [studio, { label: "Studio", state }],
  ]);
  const projects = [laptop, studio].map((environmentId) => ({
    ref: scopeProjectRef(environmentId, projectId),
    machine: machines.get(environmentId)!,
    details: {
      environmentId,
      title: "Library",
      workspaceRoot: "/library",
      faviconPath: null,
      projectIcon: null,
    },
  }));
  const threads = projects.map(({ ref }) => ({
    project: ref,
    ref: scopeThreadRef(ref.environmentId, threadId),
    title: ref.environmentId === studio ? "Waiting on Studio" : "Laptop only",
    branch: "main",
    status: "input" as const,
    updatedAt: "2026-12-26T12:00:00Z",
  }));
  return { ready: true, machines, projects: indexProjects(projects, threads) };
}

function Dashboard() {
  const query = useLocation({ select: (location) => location.search });
  return <CockpitHome inventory={fixture()} search={cockpitSearch(query)} />;
}

it("keeps the exact environment and project through a native thread visit, Back and reload", async () => {
  expect(isSidebarUtilityPage("/cockpit")).toBe(true);
  expect(isSidebarUtilityPage("/cockpit/")).toBe(true);
  await using screen = await render(<Dashboard />, { router: "/cockpit" });
  const router = screen.router!;
  await screen.getByRole("link", { name: /Library.*Studio/ }).click();
  const row = screen.getByRole("link", { name: /Waiting on Studio.*Needs input/ });
  await expect.element(row).toBeVisible();
  expect(screen.container.textContent).not.toContain("Laptop only");
  expect(router.state.location.search).toEqual(search);
  const bookmark = router.state.location.href;
  await row.click();
  await vi.waitFor(() => expect(router.state.location.pathname).toBe("/studio/review"));
  router.history.back();
  await vi.waitFor(() => expect(router.state.location.href).toBe(bookmark));
  await expect.element(row).toBeVisible();
  await screen.unmount();
  await using reloaded = await render(<Dashboard />, { router: bookmark });
  await expect.element(reloaded.getByText("Waiting on Studio")).toBeVisible();
  await reloaded.getByRole("link", { name: "Cockpit" }).click();
  await expect.element(reloaded.getByRole("heading", { name: "Projects" })).toBeVisible();
});

it("does not open stale cached threads or substitute another environment while reconnecting", async () => {
  const view = (state: Machine["state"]) => (
    <CockpitHome inventory={fixture(state)} search={search} />
  );
  await using screen = await render(view("live"));
  await expect.element(screen.getByText("Waiting on Studio")).toBeVisible();
  await screen.rerender(view("offline"));
  await expect.element(screen.getByText(/Studio is offline/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("Waiting on Studio");
  await screen.rerender(view("loading"));
  await expect.element(screen.getByText(/Loading project/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("Laptop only");
  await screen.rerender(view("live"));
  await expect.element(screen.getByText("Waiting on Studio")).toBeVisible();
});

it("distinguishes loading from empty, and rejects incomplete or malformed bookmarks", async () => {
  const empty = { ...fixture(), projects: [] };
  await using screen = await render(
    <CockpitHome inventory={{ ...empty, ready: false }} search={{}} />,
  );
  await expect.element(screen.getByText(/Loading projects/)).toBeVisible();
  expect(screen.container.textContent).not.toContain("No projects");
  await screen.rerender(<CockpitHome inventory={empty} search={{}} />);
  await expect.element(screen.getByText(/No projects available/)).toBeVisible();
  for (const raw of [
    { project: projectId },
    { env: [studio], project: projectId },
    { env: studio, project: "shared " },
    search,
  ]) {
    await screen.rerender(
      <CockpitHome inventory={raw === search ? empty : fixture()} search={cockpitSearch(raw)} />,
    );
    await expect.element(screen.getByText(/This project is unavailable/)).toBeVisible();
  }
});
