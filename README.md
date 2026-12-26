# t3cockpit

A project dashboard inside [T3 Code](https://github.com/pingdotgg/t3code) desktop. The **Cockpit** switch at the top of the sidebar toggles between projects and T3’s usual threads. Choose **Inbox** at the top of the sidebar to return to the inbox. Its count includes both items needing attention and unread replies across connected projects. The desktop uses T3’s own connections, conversations, composer, permissions and workflows. No separate Cockpit server is required.

## Clear the inbox

Cockpit opens to **Inbox** across connected projects. **Needs attention** collects pending questions, approvals, paused workflows and failures. **Unread replies** uses T3’s own visit history. Each row identifies the project and machine when known. Opening the inbox alone sends nothing. Offline machines and incomplete workflow results are flagged separately.

For thread questions, **Last response** previews the most recent assistant message before the question, when available in the loaded history. Choose **Answer** to see the context above the form. Use **Show full response** for longer messages.

Select options or type a reply, then choose **Send answer** to submit it to T3. This can resume the agent. Closing the panel keeps your answer while the item stays on this page. Navigating away discards unsent inline answers. If submission is uncertain, check the conversation before trying again.

Use the row link for attachments, existing T3 drafts, child requests, multiple pending requests or questions that cannot be answered here. Permissions and workflow decisions open in their native T3 views.

## Browse projects

Only starred projects appear in the Cockpit sidebar. Choose **All projects** to search by name, machine or path and filter by **All**, **Needs attention** or **Starred**. Use the star beside a result to add or remove a checkout. For grouped projects, the star’s tooltip identifies the machine. Open the project to star a specific checkout. The Inbox still covers all connected projects. A linked machine may supply only its name. Connect it directly in **Settings → Connections** to see its projects.

Use the sort menu beside **Projects** in the sidebar. **Priority** puts projects needing attention first. Choose **Name A–Z**, **Name Z–A** or **Recent activity** (latest open thread update across starred copies). Choose **Manual** to drag projects by their handles. With a handle focused, press Space, use the arrow keys, then press Space to drop or Escape to cancel. Unstarred projects keep their manual position if starred again. Cockpit remembers the sort and manual order on this device. The project directory and T3’s standard sidebar keep their own order.

Copies with the same repository identity share one row. A machine name appears only for projects on one machine. Open a project and expand **Environments** to switch checkouts. The current machine and path stay visible, along with any other machines that need attention. A question or approval takes priority over activity. **Starred** opens a starred copy. Selecting a checkout keeps its environment and project together when you open a thread. An unavailable checkout stays unavailable until it reconnects.

In Cockpit mode, click the project name in a thread’s breadcrumb to return to that checkout’s landing page. With Cockpit off, the same button starts a new thread as usual.

**Draft threads** appears above **Open threads** when the selected checkout has unsent T3 drafts. Select a draft to resume it in the composer. The list follows T3’s sidebar, including drafts with only attachments or a terminal. It excludes empty composers and drafts already sent.

**Open threads** lists questions and approvals first. **Project activity** sits beside the threads on wide screens and below them on smaller screens. Expand **Tracked work** or **Schedules** for details. Failed dispatches are visible even when schedules are collapsed.

Workflow questions link directly to the run in T3. Project history shows runs associated with the selected project on that machine. Follow a link to inspect the evidence and respond in T3. Opening Cockpit sends no answers and starts no agent.

## Work with a PM

1. Select a checkout and choose a top-level conversation in **PM brief preview**. To start fresh, use **Draft new PM**, check the environment, model and permissions in T3, then send the draft yourself.
2. Choose **Use as my PM** to remember a conversation on this device. Open **PM settings** (•••) beside **Project manager** to draft another PM or choose **Forget PM** to remove the shortcut. Neither changes T3 pins, shared PM assignments or schedules.
3. The brief shows **Next**, **Goal** and **Watch** when available from labeled lines in completed replies. Each line shows its turn and time. Choose **Open conversation** for context. **Earlier reply** flags older information. A brief cannot establish approval or completion.
4. Use **Ask PM** to draft a question about priorities, blockers, issues or progress, or start a project document interview or review. Check the text and send in T3. An existing composer draft is preserved. Confirm proposed edits in the conversation.

**Tracked work** saves a brief or issue URL. Use **Draft thread** to open the brief in T3, or tick it off and reopen or remove it later. Tracking alone starts no work. Stars, tracked work and PM shortcuts live in local storage, separate from private records. Keep secrets out of briefs.

## Run an optional feature workflow

1. Enable T3 Workflows on the chosen machine. Expand **Feature workflow** on a tracked item. Review [cockpit-feature.ts](workflows/cockpit-feature.ts), then use **Copy definition** and **Open definitions** to add that file in T3. Preserve other definitions. The workflow has no triggers.
2. Reopen the item. Cockpit checks the source, loaded revision, version and triggers before offering **Copy command**. Review the command and run it in a POSIX shell with the T3 CLI on that machine. Shell history can retain the brief. Each tracked item has a stable start key. Check T3’s run history before retrying.
3. Intake waits for a decision before spending model credits. Choosing **Plan** starts a planning turn. Verify the environment, checkout path, plan and permissions before **Proceed**. Implementation uses the project root. T3 queues this workflow per environment and project. A reported commit leads to a separate QA conversation. A matching QA report leads to a final review.
4. Verify the actual checkout, clean Git revision, tests and QA evidence independently. T3 targets the project root by ID. The supplied path is a prompt constraint, and the reported SHA is a claim. The workflow records a review candidate only. It grants no permission to publish, merge or deploy.

## Schedules and private operations

Expand **Schedules** for the selected PM thread or choose **Open all schedules** for the environment. Dispatch status describes sending a task. It cannot establish that work finished. Check the existing private scheduler before setting up similar tasks.

The private service still owns unattended PM check-ins, shared assignments, protected approvals, site reservations, candidate verification, audit records and private browser access. No data migration runs on startup. The [project contract](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/packages/contracts/src/project.ts) lacks a revision-checked PM field. The [desktop request policy](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/apps/desktop/src/window/RemoteRequestHeaders.ts#L88) prevents the private service from verifying the loopback origin.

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

Use `npm test` while developing. It builds in a temporary directory, runs the server and browser tests and checks the T3 workspace. It leaves the desktop build untouched.

For a checked desktop build, save unsent work and run `npm run build -- --verify`. It runs the same checks against the exact output it installs. It replaces the single `dist/` folder only after a successful build. T3 reloads the window if it watches that folder. If you previously used a review folder, select `dist/` once in **View → Use Custom Frontend…**.

For an upstream update, review the new tag and commit together, recheck the navigation patch, then test desktop navigation and restore before switching.

## License

[MIT](LICENSE). T3 Code is separately [MIT licensed](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/LICENSE) by T3 Tools Inc.
