import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { delimiter, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const root = fileURLToPath(new URL("../", import.meta.url));
export const version = readFileSync(join(root, "UPSTREAM_VERSION"), "utf8").trim();
export const expected = "a24bb3dee8a3b8af863e6ad610e0fb999738b82f";
const upstream = "https://github.com/pingdotgg/t3code";
const tools = join(root, "scripts/tools");
const modules = join(tools, "node_modules");
const platform = process.platform === "win32" ? "win" : process.platform;
const prefix = platform === "darwin" && process.arch === "arm64" ? "node-bin" : "node";
const runtime = `${prefix}-${platform}-${process.arch}`;
const nodeBin = join(modules, runtime, "bin");
const pins = JSON.parse(readFileSync(join(tools, "package.json"), "utf8"));

export function preflight() {
  console.log(`Target T3 Code ${version} • ${upstream}/releases/tag/${version}`);
  console.log(`Host ${process.platform}/${process.arch}, Node ${process.version}`);
  if (Number.parseInt(process.versions.node, 10) < 22) {
    throw new Error("Run setup with Node.js 22 or newer and npm.");
  }
  if (!pins.optionalDependencies[runtime]) {
    throw new Error("Use an arm64 or x64 build of Node on macOS, Linux or Windows.");
  }
  for (const name of ["git", "tar"]) {
    const result = spawnSync(name, ["--version"], { encoding: "utf8" });
    if (result.status !== 0) throw new Error(`Install ${name} and make it available on PATH.`);
    console.log(result.stdout.split("\n")[0]);
  }
  console.log(
    `Build tools: Node ${pins.optionalDependencies[runtime]}, pnpm ${pins.dependencies.pnpm}, Vite+ ${pins.dependencies["vite-plus"]}`,
  );
  const installed = [];
  if (process.platform === "darwin") {
    for (const folder of ["/Applications", join(homedir(), "Applications")]) {
      for (const app of ["T3 Code (Nightly)", "T3 Code"]) {
        const plist = join(folder, app + ".app/Contents/Info.plist");
        if (!existsSync(plist)) continue;
        const result = spawnSync(
          "plutil",
          ["-extract", "CFBundleShortVersionString", "raw", plist],
          { encoding: "utf8" },
        );
        if (result.status === 0) {
          installed.push("v" + result.stdout.trim());
          console.log(`${app} in ${folder}: ${installed.at(-1)}`);
        }
      }
    }
  }
  if (!installed.length) console.log("Check the installed version manually in About T3 Code.");
  return installed.length > 0 && !installed.includes(version);
}

export function prepareTools(env, doctor) {
  // Keep npm ci isolated from the caller's Node and any checkout-level node_modules.
  const marker = join(modules, ".cockpit-tools");
  const hash = createHash("sha256").update(runtime);
  for (const file of ["package.json", "package-lock.json"])
    hash.update(readFileSync(join(tools, file)));
  const stamp = hash.digest("hex");
  const node = join(nodeBin, platform === "win" ? "node.exe" : "node");
  const vp = join(modules, "vite-plus/bin/vp");
  const ready =
    existsSync(marker) &&
    readFileSync(marker, "utf8") === stamp &&
    existsSync(node) &&
    existsSync(vp) &&
    existsSync(join(modules, "pnpm/pnpm"));
  if (doctor) {
    console.log(ready ? "Local tools are installed." : "Setup will install the local tools.");
    return;
  }
  if (!ready) {
    if (!process.env.npm_execpath) throw new Error("Start the build with npm run setup.");
    console.log("Installing pinned build tools locally in scripts/tools...");
    execFileSync(
      process.execPath,
      [process.env.npm_execpath, "ci", "--include=optional", "--no-fund", "--no-audit"],
      { cwd: tools, env, stdio: "inherit" },
    );
    if (!existsSync(node))
      throw new Error(
        `npm did not install ${runtime}. Check registry access and optional dependencies.`,
      );
    writeFileSync(marker, stamp);
  }
  env.PATH = [nodeBin, join(modules, ".bin"), process.env.PATH].join(delimiter);
  return vp;
}

export function verifySource(source, tag, pin) {
  const result = spawnSync(
    "git",
    ["--no-replace-objects", "-C", source, "rev-parse", "--verify", `refs/tags/${tag}^{commit}`],
    { encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(
      `Missing Git tag ${tag} in ${source}. Unset T3CODE_SOURCE for automatic download or supply a checkout with that tag.`,
    );
  }
  const actual = result.stdout.trim();
  if (actual !== pin)
    throw new Error(`Unexpected T3 Code commit for ${tag}: ${actual} (expected ${pin}).`);
}

export function prepareSource(env, doctor) {
  const override = process.env.T3CODE_SOURCE;
  const cache = join(root, ".cockpit-cache");
  const source = override ? resolve(override) : join(cache, expected);
  if (override || existsSync(source)) {
    verifySource(source, version, expected);
    console.log(`Verified T3 Code ${expected} in ${source}`);
    return source;
  }
  console.log(`Source: ${upstream}.git (shallow fetch of ${version})`);
  if (doctor) return;
  mkdirSync(cache, { recursive: true });
  const temp = mkdtempSync(join(cache, "fetch-"));
  try {
    const git = (...args) => execFileSync("git", ["-C", temp, ...args], { env, stdio: "inherit" });
    git("init", "--quiet", "--bare");
    const ref = "refs/tags/" + version;
    git("fetch", "--depth=1", "--no-tags", `${upstream}.git`, `${ref}:${ref}`);
    verifySource(temp, version, expected);
    console.log(`Verified T3 Code ${expected}`);
    renameSync(temp, source);
    return source;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
