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

At the base, the six Team cases fail: project rows are missing from the
production draggable registry, and member work is not inside Pinned. The three
Team-off controls pass. With the repair, all nine pass. Validation artifacts
are kept outside the publishable repository; the handoff includes the exact
commit, complete diff/mbox, causal output, full test counts and privacy checks.
