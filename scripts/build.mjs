import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  lstatSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = resolve(process.env.T3CODE_SOURCE || join(root, "../t3code"));
const version = readFileSync(join(root, "UPSTREAM_VERSION"), "utf8").trim();
const expected = "a24bb3dee8a3b8af863e6ad610e0fb999738b82f";

// Only the reviewed Git object is build input. Ignore local edits in the T3 checkout.
const commit = execFileSync(
  "git",
  ["-C", source, "rev-parse", "--verify", `refs/tags/${version}^{commit}`],
  { encoding: "utf8" },
).trim();
if (commit !== expected) throw new Error(`Unexpected T3 Code commit for ${version}: ${commit}`);

// T3 reloads on a change to the selected folder. Tests never replace a desktop build.
const { values: { check: testOnly, verify } } = parseArgs({
  options: { check: { type: "boolean" }, verify: { type: "boolean" } },
});
const dest = join(root, "dist");
if (
  !testOnly &&
  existsSync(dest) &&
  (!lstatSync(dest).isDirectory() || !existsSync(join(dest, "COCKPIT-LICENSE.txt")))
) {
  throw new Error(`Refusing to replace an unrecognized build directory at ${dest}.`);
}

const build = mkdtempSync(join(tmpdir(), "t3cockpit-"));
const web = join(build, "apps/web");
// An archive lacks Git tags and the upstream manifest trails its release.
// Keep local dev servers, CI hosts and update-repository overrides out of the renderer.
const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (/^(VITE_|VERCEL_|T3CODE_)/.test(key) || key === "GITHUB_REPOSITORY") delete env[key];
}
env.APP_VERSION = version.slice(1);
function run(cwd, command, ...args) {
  execFileSync(command, args, { cwd, env, stdio: "inherit" });
}

try {
  console.log(`Building t3cockpit for ${version} (${commit.slice(0, 10)})`);
  const archive = join(build, "source.tar");
  run(root, "git", "-C", source, "archive", "--format=tar", "-o", archive, commit);
  run(build, "tar", "-xf", archive);
  rmSync(archive);
  run(build, "git", "apply", "--whitespace=error", join(root, "integration/navigation.patch"));
  cpSync(join(root, "workflows/cockpit-feature.ts"), join(web, "src/cockpit-feature.txt"));
  cpSync(join(root, "src"), join(web, "src/cockpit"), { recursive: true });
  cpSync(join(root, "integration/_chat.cockpit.tsx"), join(web, "src/routes/_chat.cockpit.tsx"));

  run(build, "vp", "i", "--frozen-lockfile");
  // Run the release's own Vite+ binary so the runner and tests share one module instance.
  env.PATH = join(build, "node_modules/.bin") + delimiter + env.PATH;
  run(web, "vp", "build");
  if (testOnly || verify) {
    // Only the disposable workspace receives contract tests and simulated agents.
    run(build, "git", "apply", "--whitespace=error", join(root, "integration/feature.test.patch"));
    cpSync(join(root, "workflows/cockpit-feature.ts"),
      join(build, "apps/server/src/workflows/cockpit-feature.fixture"));
    run(build, "git", "apply", "--whitespace=error", join(root, "integration/check-in.test.patch"));
    run(
      join(build, "apps/server"),
      "vp",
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
      "vp",
      "test",
      "run",
      "src/cockpit",
      "src/hooks/useHandleNewThread.test.ts",
      "src/components/Sidebar.browser.test.tsx",
      "src/threadRoutes.test.ts",
      "src/components/sidebar/mainAppLocation.browser.test.tsx",
    );
    run(build, "vp", "run", "check");
  }

  const output = join(web, "dist");
  if (!statSync(join(output, "index.html")).isFile()) throw new Error("Missing frontend index");
  const assets = join(output, "assets");
  const matchesPin = readdirSync(assets).some(
    (file) => file.endsWith(".js") && readFileSync(join(assets, file)).includes(env.APP_VERSION),
  );
  if (!matchesPin) throw new Error(`Built frontend is missing T3 version ${env.APP_VERSION}`);
  cpSync(join(build, "LICENSE"), join(output, "T3-CODE-LICENSE.txt"));
  cpSync(join(root, "LICENSE"), join(output, "COCKPIT-LICENSE.txt"));
  if (!testOnly) install(output);
} finally {
  rmSync(build, { recursive: true, force: true });
}

function install(output) {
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
