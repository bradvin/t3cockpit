import type { PeerLinkName } from "@t3tools/contracts";
import type { Machine } from "../portfolio/projects";

// Peer names are the extent of discovery here. A link cannot supply a direct project inventory.
export function peerCoverage(
  machines: ReadonlyMap<string, Machine>,
  results: readonly (
    | { _tag: "Initial" | "Failure" }
    | { _tag: "Success"; value: { links: readonly PeerLinkName[] } }
  )[],
  expected: number,
) {
  const peers = new Map<string, string>();
  let incomplete = results.length < expected;
  let loading = false;
  for (const result of results) {
    if (result._tag === "Failure") incomplete = true;
    if (result._tag === "Initial") loading = true;
    if (result._tag !== "Success") continue;
    for (const { environmentId, label } of result.value.links) {
      if (!machines.has(environmentId)) peers.set(environmentId, label.trim() || environmentId);
    }
  }
  return { linkedOnly: [...peers.values()].sort(), incomplete, loading };
}
