# t3cockpit

A project dashboard inside [T3 Code](https://github.com/pingdotgg/t3code) desktop. Open **Cockpit** in the sidebar, choose a project on a machine, then select a thread to continue in T3's own chat. Threads that need input or approval come first.

This first version reads the desktop's connected environments. It works without a separate cockpit server or login. It keeps each machine's project separate, hides cached thread links while offline and preserves the selection in the URL. A machine reachable only through another server's peer link may have no project inventory here. PM actions and scheduled check-ins are outside this first release.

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

This builds a fresh frontend, runs browser and navigation tests with fixtures, and runs T3's workspace checks before replacing `dist/`. For an upstream update, review the new tag and commit together, recheck the navigation patch, then test desktop navigation and restore before switching.

## License

[MIT](LICENSE). T3 Code is separately [MIT licensed](https://github.com/pingdotgg/t3code/blob/a24bb3dee8a3b8af863e6ad610e0fb999738b82f/LICENSE) by T3 Tools Inc.
