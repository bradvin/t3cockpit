# t3cockpit

An independent custom frontend for [T3 Code](https://github.com/pingdotgg/t3code). The goal is to give operators one place to see which projects need attention, answer questions and follow work across machines.

**Status** — Initial scaffold. There is no installable desktop build yet.

## Design

The cockpit will add a project dashboard and PM check-ins to T3 Code’s existing interface. T3 Code will continue to handle conversations, terminals, diffs, permissions and execution. Each action stays tied to the selected environment and project.

## Getting started

[UPSTREAM_VERSION](UPSTREAM_VERSION) pins the T3 Code release targeted by this scaffold. [CockpitHome](src/CockpitHome.tsx) is a read-only React component that accepts project data from its host. This repository contains only the cockpit additions.

The first integration milestone is to render that component in a matching T3 Code web build using its native project inventory. See the [desktop custom frontend guide](https://github.com/pingdotgg/t3code/blob/main/docs/user/custom-frontends.md) for how to load a trusted build and restore the bundled interface.

## License

[MIT](LICENSE). T3 Code is separately [MIT licensed](https://github.com/pingdotgg/t3code/blob/main/LICENSE) by T3 Tools Inc.
