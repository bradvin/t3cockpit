import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { root, verifySource, version } from "./bootstrap.mjs";

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), "cockpit fixture "));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test("only the reviewed tag is accepted, independent of HEAD and working files", (t) => {
  const dir = fixture(t);
  const git = (...args) =>
    execFileSync(
      "git",
      [
        "-C",
        dir,
        "-c",
        "user.name=Cockpit",
        "-c",
        "user.email=test@example.org",
        "-c",
        "commit.gpgSign=false",
        ...args,
      ],
      { encoding: "utf8" },
    ).trim();
  git("init", "-q");
  git("commit", "--allow-empty", "-qm", "pinned");
  const pin = git("rev-parse", "HEAD");
  git("tag", "--no-sign", "-a", version, "-m", "release");
  git("commit", "--allow-empty", "-qm", "later");
  const head = git("rev-parse", "HEAD");
  const file = join(dir, "local");
  writeFileSync(file, "preserve me");
  verifySource(dir, version, pin);
  assert.throws(() => verifySource(dir, version, head), /Unexpected T3 Code commit/);
  assert.throws(() => verifySource(dir, "missing", pin), /Missing Git tag/);
  assert.equal(git("rev-parse", "HEAD"), head);
  assert.equal(readFileSync(file, "utf8"), "preserve me");
});

function checkout(t) {
  const dir = fixture(t);
  for (const name of [
    "UPSTREAM_VERSION",
    "scripts/build.mjs",
    "scripts/bootstrap.mjs",
    "scripts/tools/package.json",
    "scripts/tools/package-lock.json",
  ]) {
    cpSync(join(root, name), join(dir, name));
  }
  return dir;
}

function run(dir, args, source = "") {
  return spawnSync(process.execPath, ["scripts/build.mjs", ...args], {
    cwd: dir,
    env: { ...process.env, T3CODE_SOURCE: source },
    encoding: "utf8",
  });
}

test("doctor reports the target without fetching or installing", (t) => {
  const dir = checkout(t);
  const result = run(dir, ["--doctor"]);
  assert.ok(result.stdout.includes(version));
  if (result.status !== 0) assert.match(result.stderr, /Installed desktop version differs/);
  for (const path of [".cockpit-cache", "scripts/tools/node_modules", "dist"]) {
    assert.equal(existsSync(join(dir, path)), false);
  }
});

test("an unknown dist is preserved, even before source resolution", (t) => {
  const dir = checkout(t);
  mkdirSync(join(dir, "dist"));
  const file = join(dir, "dist/index.html");
  writeFileSync(file, "another project");
  const result = run(dir, [], join(dir, "missing"));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unrecognized build directory/);
  assert.equal(readFileSync(file, "utf8"), "another project");
});

test("a bad explicit source fails closed without touching a previous build", (t) => {
  const dir = checkout(t);
  mkdirSync(join(dir, "dist"));
  writeFileSync(join(dir, "dist/COCKPIT-LICENSE.txt"), "fixture");
  const file = join(dir, "dist/index.html");
  writeFileSync(file, "previous");
  const result = run(dir, [], join(dir, "missing"));
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Missing Git tag/);
  assert.equal(readFileSync(file, "utf8"), "previous");
  assert.equal(existsSync(join(dir, ".cockpit-cache")), false);
});
