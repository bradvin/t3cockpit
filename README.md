# t3cockpit

A project dashboard inside [T3 Code](https://github.com/pingdotgg/t3code) desktop. Look for **Cockpit** above **Search** in the left sidebar. T3 still opens your usual chat or draft. Select **Cockpit** to see which projects need a decision, then open a conversation in T3's own chat. Opening a thread leaves questions and permissions unanswered.

## Find a checkout

Cockpit groups projects by T3's repository identity. A single environment appears beside the project name. A repository on several machines appears once, with the machines and checkout paths listed on its project page. Projects without a shared identity stay separate. T3's own sidebar preferences stay unchanged.

The first visit opens the checkout with the most urgent work. A question or approval takes priority over activity. Use **Environments** to change checkouts. Back, reload and the Cockpit breadcrumb preserve the selection. If the selected machine disconnects, its thread links stay hidden until it reconnects. You can still choose another available checkout.

Cockpit reads T3's live project and thread lists. Linked machines can supply names without a project list. Use **Settings → Connections** to connect directly. The dashboard shows all available projects while private Cockpit stars, PM assignments, tracked work and scheduled check-ins remain in the standalone cockpit. T3 pins do not identify a PM or a starred project.

## Read a PM brief

Open a project, select its checkout and choose a top-level conversation in **PM brief preview**. Pick the PM thread you recognize. This selection lasts only while you are on the page. It starts no turn and changes no assignments or pins.

**Goal**, **Next** and **Watch** come from labeled lines in the completed replies T3 has loaded. Each line shows its turn and time. **Earlier reply** means a newer reply or turn exists. A new plan clears an older warning unless the PM repeats it. **No recent update** means the loaded replies contain no applicable line. Choose **Open conversation** to see the context. A brief never establishes approval or completion.

The private cockpit remains responsible for assigning or replacing a PM, starting work and scheduling checks. The pinned T3 [project update contract](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/packages/contracts/src/project.ts) lacks a revision-checked PM field. The packaged [desktop request policy](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/apps/desktop/src/window/RemoteRequestHeaders.ts#L88) strips the origin on loopback requests, so the private service cannot verify it. The preview reads directly from T3.

## Check for existing schedules

Select a conversation in **PM brief preview** to see T3 tasks bound to that thread in the selected project and environment. Select a task title to inspect it in T3 settings. A dispatch status describes sending the task. It cannot establish that the work finished. An empty list says nothing about private PM check-ins, tasks that create new threads or other machines.

The desktop only reads schedules. The private cockpit remains the sole PM scheduler. Check there before scheduling similar work in T3. No migration, background model turn or automatic reply runs when you open this view.

Checked builds test the pinned server using in-memory fixtures. The [scheduled task probe](integration/check-in.test.patch) reproduces a send after an unreadable queue. The [workflow test](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/apps/server/src/workflows/Workflows.test.ts#L1547-L1582) demonstrates extra correction turns. [Continuing a thread](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/apps/server/src/workflows/WorkflowAgentThreads.ts#L181-L207) also keeps its permissions. Recheck these limits on upgrades. Unattended checks require enforced read-only assessment, a separate action limit, verifiable receipts and recovery without replay.

## Build locally

Use Git, tar, Node.js, npm and [Vite+](https://viteplus.dev/guide/). Check **About T3 Code** against [UPSTREAM_VERSION](UPSTREAM_VERSION) before loading the frontend. The build expects a local T3 Code Git checkout with that release tag at `../t3code`. For another location, set `T3CODE_SOURCE` to its path. Its working files and current branch stay untouched.

```sh
npm run build
```

On macOS you can install this release's build tools locally instead of changing your system versions.

```sh
npm install --no-save --no-package-lock node@26.14.0 pnpm@12.26.0 vite-plus@1.9.0
```

The [build script](scripts/build.mjs) verifies the release commit, exports it into a temporary directory, applies the [sidebar changes](integration/navigation.patch) and stages the [route](integration/_chat.cockpit.tsx) and [dashboard](src/portfolio/CockpitHome.tsx). It uses the upstream lockfile and puts the complete web build in `dist/`. Allow disk space for the T3 workspace and dependencies.

## Load or restore

1. Review the source first. A custom frontend has access to the desktop bridge and your connected environments.
2. In T3 Code choose **View → Use Custom Frontend…**, select the absolute path to `dist/` and choose **Trust and Use**. T3 watches that folder for rebuilds.
3. Choose **View → Restore Bundled Frontend** to switch back. This setting affects only this desktop. See the [upstream guide](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/docs/user/custom-frontends.md).

## Verify changes

Install the pinned Playwright Chromium headless shell once, then run the checked build.

```sh
npx --yes playwright@1.64.1 install --only-shell chromium
npm test
```

You can keep using the desktop while developing. Source edits leave a selected build folder alone. T3 reloads the window when that folder's build changes, so save unsent work before replacing it or switching folders.

| Command | Effect |
| --- | --- |
| `npm test` | Builds in a temporary directory, runs fixture and navigation tests and checks the T3 workspace. Leaves desktop folders untouched. |
| `npm run build:review` | Runs the same checks and writes a separate `dist-review/` for trying changes while the desktop uses `dist/`. |
| `npm run build:review -- --slot=pm` | Writes the checked build to `dist-review-pm/` while keeping `dist/` and `dist-review/` intact. Each slot name selects its own folder. |
| `npm run build` | Replaces `dist/` after a successful build. A desktop watching it may reload. |

Use **View → Use Custom Frontend…** to try the review folder or return to the previous build. For an upstream update, review the new tag and commit together, recheck the navigation patch, then test desktop navigation and restore before switching.

## License

[MIT](LICENSE). T3 Code is separately [MIT licensed](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/LICENSE) by T3 Tools Inc.
