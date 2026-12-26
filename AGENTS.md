# T3 Cockpit

## Set up Cockpit for a user

When asked to install, set up or run Cockpit, follow these steps on the machine running T3 Code desktop. Use a persistent checkout. A folder on a remote agent host won’t work for a local desktop.

1. Read [UPSTREAM_VERSION](UPSTREAM_VERSION). Check for Git, tar, Node.js 22+ and npm. Use an existing version manager or user-local tools if needed. Avoid changing global defaults. If access or a system install is necessary, explain exactly what is missing.
2. Review [the build](scripts/build.mjs) and [bootstrap](scripts/bootstrap.mjs). Run `npm run setup` from the repo root. This handles tool installation, the upstream checkout and the build. No global pnpm, Vite+, separate T3 clone, dev server, API keys, pnpm approvals or workflow setup are needed. On a repeat install, save unsent work first if T3 is watching this checkout.
3. Wait for exit code 0 and `Desktop frontend ready at`. Verify that the reported folder contains a nonempty `index.html`. If setup fails, use `npm run doctor` and [troubleshooting](README.md#updates-and-troubleshooting). Fix recoverable issues and retry. Keep the last working build and the upstream pins intact.
4. Report the exact target version and absolute **folder** path. If the installed version is unknown, ask the user to confirm it in **About T3 Code** before loading. For a missing or mismatched desktop, give the matching release link printed by setup. Do not change their desktop version or recommend loading incompatible code.
5. Leave the trust decision to the user. Explain that the frontend has desktop permissions and future rebuilds may reload it. Give the steps to save drafts, choose **View → Use Custom Frontend…**, paste the path, choose **Trust and Use** if trusted, then enable **Cockpit** in the sidebar. **View → Restore Bundled Frontend** switches back. Never edit T3 preferences to bypass the prompt.

Setup requires no code edits or commits. For development, see [the checks](README.md#development).

## Rebuild the desktop after every commit

Immediately after each successful commit in this repository, run `npm run build` from the repository root. Do this in the same thread, without prompting, before making another commit or handing back the work. This applies to every commit, including documentation changes and amendments.

The build replaces `dist/`, which T3 Code watches for changes when that folder is selected as its custom frontend. Leave the folder in place and keep generated files out of Git.

- Wait for exit code 0 and the `Desktop frontend ready at` message. Confirm the reported folder contains `index.html`.
- Use `npm run build -- --verify` when running the full checks as part of the rebuild. `npm test` alone leaves the desktop unchanged.
- If the build fails, preserve the last working desktop build, diagnose the failure and retry. If blocked, tell the user which commit failed to build and why.
- Report the rebuild result. Only say T3 reloaded if you observed it.
