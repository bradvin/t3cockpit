# T3 Cockpit

A project dashboard for [T3 Code](https://github.com/pingdotgg/t3code) desktop. Catch up on questions, approvals, unread replies and drafts across machines in [one inbox](docs/guide.md#clear-the-inbox).

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/dashboard-dark.png">
  <img src="docs/screenshots/dashboard-light.png" alt="T3 Cockpit showing the Atlas demo project, its offline maps launch brief, open threads, two checkouts and workflow history.">
</picture>

Cockpit uses your existing T3 connections, permissions and composer. You can switch back to the usual thread list from the sidebar. No extra server, API key or workflow is required.

**Compatibility** — This checkout targets [T3 Code Nightly 0.1.16-nightly.20261211.6081](https://github.com/pingdotgg/t3code/releases/tag/v0.1.16-nightly.20261211.6081). Check **About T3 Code** against [UPSTREAM_VERSION](UPSTREAM_VERSION) before loading it. Other releases may have a different desktop bridge.

## Give this to your agent

Copy this into a coding agent on the **same computer as T3 Code**.

> Set up https://github.com/bradvin/t3cockpit for my T3 Code desktop. Use a persistent local checkout, follow AGENTS.md and run the setup command. Verify the build, tell me which desktop version it needs and give me the absolute folder path to paste into T3. Leave the final trust decision to me.

## Setup

Start with Git, tar, Node.js 22 or newer with npm, internet access and several GB of free space. Use a folder you’ll keep. T3 watches it for updates.

```sh
git clone https://github.com/bradvin/t3cockpit.git
cd t3cockpit
npm run setup
```

Already cloned? Run just `npm run setup`. It installs pinned Node, pnpm and Vite+ tools locally, fetches the T3 release tag, checks its commit and builds the frontend in a temporary workspace using T3’s frozen lockfile. It checks the output before replacing a previous Cockpit build. The first run downloads a large workspace and can take several minutes.

### Open Cockpit

1. Save unsent work. Confirm **About T3 Code** matches the version printed by setup.
2. Choose **View → Use Custom Frontend…** and paste the full folder path printed after `Desktop frontend ready at`. On Windows or Linux, press **Alt** to reveal the menu if hidden.
3. Choose **Trust and Use** only if you trust the checkout and its future changes. A custom frontend can read conversations and run commands in connected environments. Enable **Cockpit** at the top of the sidebar and open **Inbox** or **Projects**.

**To switch back**, choose **View → Restore Bundled Frontend**, even if the page is blank. Restore before moving or deleting this checkout. See [T3’s custom frontend guide](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/docs/user/custom-frontends.md).

## Features

- **One inbox across machines.** Review pending questions, approvals, paused workflows and unread replies across connected projects. Resume drafts saved on this device.
- **Inline answers.** Read the agent’s last response and answer supported questions directly in the inbox. Open approvals and workflow decisions in T3.
- **Project directory.** Search by name, machine or path. Switch between checkouts of the same repository. Sort starred projects by priority, name or recent activity, or drag them into your preferred order.
- **Project dashboard.** Start a thread or pick up an open one, with questions and approvals listed first. Jump to GitHub issues and pull requests.
- **Project manager.** Choose a PM conversation for each checkout. See goals, next steps and risks from labeled replies, ask follow-up questions and check when the next scheduled check-in is due.
- **Tracked work and workflows.** Save a brief or issue URL, turn it into a thread draft and mark it complete. Review workflow history or use the optional feature workflow for planning, implementation and QA.

See the [user guide](docs/guide.md) for step-by-step instructions.

## TODO

The goal is for a project manager (PM) to advance approved work in T3 Code, verify the result and bring decisions back to you. The [autonomous project management plan](.project/goals.md) describes how we’ll test these milestones, in priority order.

- [ ] **Autonomous check-ins.** Advance one approved step, answer a routine question from a confirmed decision or follow up on stalled work. Verify that work resumed. Prevent duplicate actions after a restart or an uncertain response.
- [ ] **PM onboarding and handover.** Connect cloning, project registration and PM setup. Share and pin the assigned PM, carry confirmed decisions into a handover and open native PM chat alongside the dashboard.
- [ ] **Work intake and issue management.** Import issues into a review queue and start one T3 thread per approved task. Show next steps, thread filters and progress history across projects.
- [ ] **Approvals and evidence.** Tie approvals to the exact revision and project rules. Reserve staging sites, retain independent QA results and recover interrupted work without repeating it.

Merging, deployment and publishing remain separate human decisions.

## Updates and troubleshooting

- Run `npm run doctor` for a local check of prerequisites, the target release, cached source and output location. It downloads nothing. It checks standard macOS application folders for version mismatches. On other platforms, check **About T3 Code** manually.
- **Desktop updated?** Restore the bundled frontend if versions differ. Use a Cockpit revision targeting your installed version. Changing the tag alone skips necessary compatibility work.
- **Updating Cockpit?** Save drafts first. Review incoming changes, then run `git pull --ff-only` on a clean branch and rerun `npm run setup`. A watched build can reload the desktop.
- **Download failed?** Check access to GitHub and the npm registry, then rerun setup. To reuse a local T3 Git repository, set `T3CODE_SOURCE` to its path. It must have the exact release tag. The build ignores uncommitted changes and leaves its branch alone.
- **Tool or source cache damaged?** Remove only the generated `scripts/tools/node_modules/` or `.cockpit-cache/` in this checkout and rerun setup. If setup refuses an unfamiliar `dist/`, keep it and use a fresh checkout.
- **Reporting a problem?** Include the OS, desktop version, Cockpit revision and first failing command. Redact private paths, tokens and conversation content.

## Development

| Command | Result |
| --- | --- |
| `npm run test:setup` | Fast setup tests using local fixtures |
| `npm run screenshots` | Recreates the dashboard and inbox screenshots in light and dark themes |
| `npm test` | Temporary build, server and browser tests, and upstream workspace checks. Leaves `dist/` alone |
| `npm run build` | Rebuilds the desktop folder |
| `npm run build -- --verify` | Runs the full checks before replacing `dist/` |

Checked builds and screenshot runs install the upstream Playwright Chromium headless shell if needed. Linux hosts may also need system libraries for Chromium. The [build script](scripts/build.mjs) applies the [navigation patch](integration/navigation.patch) and stages the [route](integration/_chat.cockpit.tsx) and [dashboard](src/portfolio/CockpitHome.tsx) in a disposable T3 workspace.

The [demo fixture](scripts/demo.browser.test.tsx) supplies fictional projects, conversations, schedules and workflow runs. Edit it and run `npm run screenshots` to refresh the PNGs in [docs/screenshots](docs/screenshots). The command runs in an isolated browser and leaves your desktop data and `dist/` untouched.

For an upstream upgrade, review the [tag](UPSTREAM_VERSION), [commit](scripts/bootstrap.mjs) and [tool versions](scripts/tools/package.json) together. Refresh the tool lockfile with `npm install --package-lock-only --prefix scripts/tools` when pins change. Recheck the patches, run the checked build and test desktop navigation and restore.

## License

[MIT](LICENSE). T3 Code is separately [MIT licensed](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/LICENSE) by T3 Tools Inc.
