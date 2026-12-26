import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { expected, preflight, prepareSource, prepareTools, root, version } from "./bootstrap.mjs";

const {
  values: { check: testOnly, verify, setup, doctor, screenshots },
} = parseArgs({
  options: {
    check: { type: "boolean" },
    verify: { type: "boolean" },
    setup: { type: "boolean" },
    doctor: { type: "boolean" },
    screenshots: { type: "boolean" },
  },
});

try {
  main();
} catch (error) {
  console.error("Cockpit build failed:", error.message);
  process.exitCode = 1;
}

function main() {
  if (screenshots && (setup || verify || testOnly || doctor))
    throw new Error("Run npm run screenshots separately from builds and checks.");
  if (setup && testOnly) throw new Error("Use npm run setup -- --verify for a checked install.");
  const mismatch = preflight();
  if (mismatch) {
    const warning =
      "Installed desktop version differs from the target. Use the matching release before loading Cockpit.";
    if (setup || doctor) throw new Error(warning);
    console.warn(warning);
  }
  const dest = join(root, "dist");
  const previous = lstatSync(dest, { throwIfNoEntry: false });
  if (
    !testOnly &&
    !screenshots &&
    previous &&
    (!previous.isDirectory() || !existsSync(join(dest, "COCKPIT-LICENSE.txt")))
  ) {
    throw new Error(`Refusing to replace an unrecognized build directory at ${dest}.`);
  }

  // An archive lacks Git tags and the upstream manifest trails its release.
  // Keep local dev servers, CI hosts and update-repository overrides out of the renderer.
  const env = { ...process.env };
  for (const key of Object.keys(env)) {
    if (/^(VITE_|VERCEL_|T3CODE_)/.test(key) || key === "GITHUB_REPOSITORY") delete env[key];
  }
  // The upstream workspace needs its development dependencies even in production shells.
  delete env.NODE_ENV;
  env.APP_VERSION = version.slice(1);
  env.GIT_TERMINAL_PROMPT = "0";
  env.GIT_NO_REPLACE_OBJECTS = "1";
  const source = prepareSource(env, doctor);
  const bootstrapVp = prepareTools(env, doctor);
  if (doctor) {
    console.log(`Desktop build: ${hasIndex(dest) ? dest : "not built yet"}`);
    return;
  }
  const build = mkdtempSync(join(tmpdir(), "t3cockpit-"));
  const web = join(build, "apps/web");
  const vp = join(build, "node_modules/vite-plus/bin/vp");
  function run(cwd, command, ...args) {
    execFileSync(command, args, { cwd, env, stdio: "inherit" });
  }

  try {
    console.log(
      `${screenshots ? "Capturing" : "Building"} t3cockpit for ${version} (${expected.slice(0, 10)})`,
    );
    const archive = join(build, "source.tar");
    run(root, "git", "-C", source, "archive", "--format=tar", "-o", archive, expected);
    run(build, "tar", "-xf", archive);
    rmSync(archive);
    run(build, "git", "apply", "--whitespace=error", join(root, "integration/navigation.patch"));
    cpSync(join(root, "workflows/cockpit-feature.ts"), join(web, "src/cockpit-feature.txt"));
    cpSync(join(root, "src"), join(web, "src/cockpit"), { recursive: true });
    cpSync(join(root, "integration/_chat.cockpit.tsx"), join(web, "src/routes/_chat.cockpit.tsx"));

    run(build, "node", bootstrapVp, "i", "--frozen-lockfile");
    // Run the release's own Vite+ binary so the runner and tests share one module instance.
    if (!screenshots) run(web, "node", vp, "build");
    if (testOnly || verify || screenshots) {
      run(web, "node", "node_modules/playwright/cli.js", "install", "--only-shell", "chromium");
      if (screenshots) {
        const fixture = "src/cockpit/demo.browser.test.tsx";
        cpSync(join(root, "scripts/demo.browser.test.tsx"), join(web, fixture));
        run(web, "node", vp, "test", "run", fixture);
        const folder = join(root, "docs/screenshots");
        mkdirSync(folder, { recursive: true });
        for (const view of ["dashboard", "inbox"]) {
          for (const theme of ["light", "dark"]) {
            const file = `${view}-${theme}.png`;
            cpSync(join(web, "src/cockpit", file), join(folder, file));
          }
        }
        console.log(`Screenshots ready at ${folder}`);
        return;
      }
      // Only the disposable workspace receives contract tests and simulated agents.
      run(
        build,
        "git",
        "apply",
        "--whitespace=error",
        join(root, "integration/feature.test.patch"),
      );
      cpSync(
        join(root, "workflows/cockpit-feature.ts"),
        join(build, "apps/server/src/workflows/cockpit-feature.fixture"),
      );
      run(
        build,
        "git",
        "apply",
        "--whitespace=error",
        join(root, "integration/check-in.test.patch"),
      );
      run(
        join(build, "apps/server"),
        "node",
        vp,
        "test",
        "run",
        "src/scheduledTasks/ScheduledTaskService.test.ts",
        "src/workflows/Workflows.test.ts",
        "src/workflows/WorkflowRuntime.test.ts",
        "-t",
        "a task paused while|Cockpit compatibility|Cockpit feature|an agent returns checked data",
      );
      run(
        web,
        "node",
        vp,
        "test",
        "run",
        "src/cockpit",
        "src/hooks/useHandleNewThread.test.ts",
        "src/components/Sidebar.browser.test.tsx",
        "src/threadRoutes.test.ts",
        "src/components/sidebar/mainAppLocation.browser.test.tsx",
      );
      run(
        web,
        "node",
        vp,
        "test",
        "run",
        "src/components/ChatView.browser.test.tsx",
        "-t",
        "Cockpit PM",
      );
      run(build, "node", vp, "run", "check");
    }

    const output = join(web, "dist");
    if (!hasIndex(output)) throw new Error("Missing or empty frontend index");
    const assets = join(output, "assets");
    const matchesPin = readdirSync(assets).some(
      (file) => file.endsWith(".js") && readFileSync(join(assets, file)).includes(env.APP_VERSION),
    );
    if (!matchesPin) throw new Error(`Built frontend is missing T3 version ${env.APP_VERSION}`);
    cpSync(join(build, "LICENSE"), join(output, "T3-CODE-LICENSE.txt"));
    cpSync(join(root, "LICENSE"), join(output, "COCKPIT-LICENSE.txt"));
    if (!testOnly) install(output, dest);
  } finally {
    rmSync(build, { recursive: true, force: true });
  }

  if (setup) {
    console.log(`Save drafts and confirm About T3 Code shows ${env.APP_VERSION}.`);
    console.log(
      "View → Use Custom Frontend… → select the folder above → Trust and Use only if you trust this code.",
    );
    console.log("Enable Cockpit in the sidebar. To undo, choose View → Restore Bundled Frontend.");
  }
}

function hasIndex(directory) {
  const index = statSync(join(directory, "index.html"), { throwIfNoEntry: false });
  return index?.isFile() && index.size > 0;
}

function install(output, dest) {
  // Keep the last working build available until the new build has succeeded.
  const staging = mkdtempSync(join(root, ".cockpit-output-"));
  const backup = join(staging, "previous");
  try {
    cpSync(output, join(staging, "next"), { recursive: true });
    if (existsSync(dest)) renameSync(dest, backup);
    try {
      renameSync(join(staging, "next"), dest);
    } catch (error) {
      if (existsSync(backup)) renameSync(backup, dest);
      throw error;
    }
  } catch (error) {
    if (existsSync(backup))
      throw new Error(`Previous build preserved at ${backup}`, { cause: error });
    rmSync(staging, { recursive: true, force: true });
    throw error;
  }
  rmSync(staging, { recursive: true, force: true });
  console.log(`Desktop frontend ready at ${dest}`);
}
