# Team drag-and-drop / pin repair

Base: `f25971a69c64f2f33d70c51f7a14a928cc405b22`.

Team remains visually in the same position, but now renders inside the active
organization mode's existing production DndContext and SectionThreadDndProvider.
The lookup registers its chief, member and lead-scoped project trees alongside
native rows and Pinned. Explicit member-tree parent keys keep those trees from
discarding the drag context. Team's render-only containers use real BB project
IDs for drop guards, never `team:<lead>` as a native project ID or custom section.
Drops do not create or change Harbormaster assignment ownership.

One pinned-state calculation spans both placement partitions before display
filtering. Its effective IDs (including descendants) exclude work from both Team
project and member trees. Pinned receives the complete tree, retaining native
pin ordering, nesting and collapsed-section activity.

## Reproduce without a live bb instance

Node 24 (validated with 24.22.1), npm 11.19.1, Linux:

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm rebuild better-sqlite3
npm run typecheck
npm test
npm run lint
# The CLI package is used ONLY as the local builder, not installed into bb.
npm exec --yes --package=bb-app@0.50.1 -- npm run build
npm run check:bundle
npm run test:built
node scripts/check-public-identity.mjs f25971a69c64f2f33d70c51f7a14a928cc405b22
# gitleaks 8.30.1, using repository rules, with redacted output:
gitleaks git --log-opts=f25971a69c64f2f33d70c51f7a14a928cc405b22..HEAD --redact
```

The builder warns that its SDK is newer than the pinned 0.6.104; do not run
`bb plugin types` or change the pin. The pinned SDK is used for typechecking and
tests. No host/provider/settings calls, plugin install/reload, or paid starts
are needed. The slot tests use the public SDK's in-process test host and fictional
fixtures only.

## Causal regression

`app/workbench/TeamDnd.integration.test.tsx` loads `app.tsx` through
`loadPluginApp` and renders its registered thread-list slot. It observes the
real dnd-kit context, requires connected production draggable/droppable nodes,
and dispatches dnd-kit lifecycle events to the production callbacks. No
Workbench hook, provider, tree, lookup or mutation handler is replaced. This
is not an end-to-end browser pointer/sensor test.

Across chronological, project and machine modes, it covers relocated project
work and nested reviews, member work and reviews, native rows, nesting previews,
SDK nesting/detach/pin mutations and pinned reorder. Pin cases include a
projectless member task, explicitly pinned parent and child, inherited pinned
descendants, Team project work, and ordinary Personal/project pins. Team-off
controls exercise native nesting in every mode.

To prove causality, create a detached worktree at the base, copy only the new
regression test into it, and install the same lockfile dependencies (or symlink
the fixed checkout's node_modules). Run the focused test from each worktree:

```sh
npm test -- app/workbench/TeamDnd.integration.test.tsx
```

For the original nine cases, run with
`-t 'shares production|collects member/project/native|preserves native'`.
At the base, the six Team cases fail: project rows are missing from the
production draggable registry, and member work is not inside Pinned. The three
Team-off controls pass. At `cc676e8`, those nine pass. Validation artifacts
are kept outside the publishable repository; the handoff includes the exact
commit, complete diff/mbox, causal output, full test counts and privacy checks.


## Persisted member order follow-up

Review of `cc676e8fc51ba7316ae3911076daca3255dcc19b` caught that root
member-to-member reorder drops were still classified as unchanged. The follow-up
opts only visible, unpinned member **home roots** into a container-reorder
operation. Native lists, project tasks, descendant work, chief and project
headers do not opt in. Row nest-band drops still follow the existing nesting
path; pin/unpin and pinned ordering remain separate native operations.

`teamMemberOrder` is an additive Workbench preference, not a Team/Boat DTO field.
It stores stable `memberId` strings through `createSyncedPreferenceAtom`: immediate
atom update and local mirror, debounced `setPreference`, existing server KV
(`preference:teamMemberOrder`), and the existing realtime preference channel.
It has the same bounded string-list validation as other layout orders, default
`[]`, and no legacy key or migration. No Team RPC/native-thread mutation is used
for member reorder. Persistence failures use the unchanged preference-sync
behavior (warning and local mirror; no new rollback policy).

Empty/unrecognized order retains producer order. Known saved members lead;
new members append in producer order. Duplicate/stale IDs are ignored, names and
home-chat replacements do not change the stored identity, and a subsequent
explicit reorder prunes departed roster IDs. `reorderStoredOrder` retains slots
for pinned or temporarily unavailable homes still present in the roster. Both
the rendered member tree and production DnD lookup use the same comparator.
No CSS, artwork, layout controls, DTOs or native Personal semantics change.

The expanded root integration has 15 cases. Six new cases fail on `cc676e8`:
three show forward reordering still producing the old rendered order, and three
show the missing persisted order when a member is Pinned. After the fix, they
assert forward/backward rendered order, descendants moving with their home,
cancel/self-drop no-ops, debounced preference writes, and fresh remounts after
resetting *all* preference-sync/atom state, in every organization mode. A fake
host KV is the only order state carried across those remounts. The pin cases
also remount after unpinning to verify the retained member slot. The original
nine adjacent cases assert that their paths never write the member preference.

The reviewer-supplied root regression was inspected as untrusted test data and
run unchanged, without its artifact scripts: three failures on `cc676e8`, three
passes with this repair. This is a rerun of the reviewer's regression, not a
claim that independent re-review has already approved the new head. Unit tests
cover roster churn/identity and the actual server preference registration,
including fake-KV round trip, realtime publication and invalid-value rejection.
