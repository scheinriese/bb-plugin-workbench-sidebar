// @vitest-environment jsdom
// Exercise the registered plugin slot and its real DndContext/row registrations.
// Only observe dnd-kit and dispatch its lifecycle events: no mocked Workbench
// hooks, trees, lookups, providers or mutation handlers. All host data is fake.
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type {
  DndContext,
  useDndContext,
  DragStartEvent,
  DragOverEvent,
  DragEndEvent,
} from "@dnd-kit/core";
import { loadPluginApp, renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { teamFixture } from "./team-fixtures.js";
import { makeSidebarThread } from "../model/fixtures.js";
import {
  defaultPreferences,
  type OrganizationMode,
} from "../../shared/preferences.js";
import {
  resetPreferencesSyncForTest,
  setPreferencesMirrorStorageForTest,
} from "../preferences/preferences-sync.js";
import { getSidebarThreadRowDroppableId } from "../rows/sidebarThreadRowDroppable.js";

const observed = vi.hoisted(() => ({
  props: null as ComponentProps<typeof DndContext> | null,
  context: null as ReturnType<typeof useDndContext> | null,
}));
vi.mock("@dnd-kit/core", async (original) => {
  const actual = await original<typeof import("@dnd-kit/core")>();
  function Probe() {
    observed.context = actual.useDndContext();
    return null;
  }
  return {
    ...actual,
    DndContext: (props: ComponentProps<typeof DndContext>) => {
      observed.props = props;
      return (
        <actual.DndContext {...props}>
          <Probe />
          {props.children}
        </actual.DndContext>
      );
    },
  };
});
const app = await loadPluginApp(() => import("../../app.js"));
afterEach(() => {
  cleanup();
  resetPreferencesSyncForTest();
  setPreferencesMirrorStorageForTest(undefined);
  observed.props = null;
  observed.context = null;
});
async function mount(mode: OrganizationMode, enabled = true, pins = false) {
  setPreferencesMirrorStorageForTest(null);
  const f = teamFixture();
  f.threads.push(
    makeSidebarThread({
      id: "example-member-work",
      projectId: "personal",
      parentThreadId: "thr_olive",
      sectionId: "example-section",
    }),
    makeSidebarThread({
      id: "example-review",
      projectId: "personal",
      parentThreadId: "example-member-work",
    }),
    makeSidebarThread({
      id: "example-project-review",
      projectId: "web",
      parentThreadId: "thr_checkout",
    }),
    makeSidebarThread({ id: "example-native", projectId: "personal" }),
    makeSidebarThread({ id: "example-native-project", projectId: "web" }),
    makeSidebarThread({
      id: "example-native-child",
      projectId: "web",
      parentThreadId: "example-native-project",
    }),
  );
  if (pins)
    for (const id of [
      "thr_nora",
      "thr_scout",
      "example-member-work",
      "example-review",
      "thr_checkout",
      "example-native",
      "example-native-project",
    ]) {
      const t = f.threads.find((t) => t.id === id)!;
      t.pinnedAt = 20;
      t.isPinned = true;
    }
  const update = vi.fn(async () => undefined as never);
  const pin = vi.fn(async () => undefined as never);
  const reorderPinned = vi.fn(async () => undefined as never);
  renderSlot(
    app.threadLists[0]!,
    {
      activeThreadId: null,
      activeProjectId: null,
      isCompactViewport: false,
      onNavigate() {},
      searchQuery: "",
    },
    {
      sidebarThreads: {
        status: "ready",
        threads: f.threads,
        projects: f.projects,
        sections: [
          {
            id: "example-section",
            name: "Example section",
            createdAt: 1,
            updatedAt: 1,
          },
        ],
      },
      rpc: {
        listPreferences: () => ({
          preferences: { ...defaultPreferences(), organizationMode: mode },
        }),
        setPreference: (value) => value,
        teamArtwork: () => ({}),
      },
      sdk: {
        threads: { update, pin, reorderPinned },
        plugins: {
          callRpc: async () =>
            ({
              version: 1,
              revision: "example",
              threads: f.states,
              truncated: false,
              team: enabled ? f.team : undefined,
            }) as never,
        },
      },
    },
  );
  await screen.findByLabelText(
    enabled ? "Open Nora, chief of staff" : "Open Nora",
  );
  await waitFor(() =>
    expect(screen.queryByLabelText("Loading sidebar navigation")).toBeNull(),
  );
  return { update, pin, reorderPinned };
}
function registered(id: string) {
  const node = observed.context!.draggableNodes.get(id);
  expect(node, `${id} must be a production draggable`).toBeDefined();
  expect(node!.node.current?.isConnected).toBe(true);
  expect(
    observed.context!.droppableContainers.get(
      getSidebarThreadRowDroppableId(id),
    )?.disabled,
  ).toBe(false);
}
async function start(id: string) {
  registered(id);
  await act(async () =>
    observed.props!.onDragStart!({ active: { id } } as DragStartEvent),
  );
}
async function over(active: string, target: string) {
  await act(async () =>
    observed.props!.onDragOver!({
      active: { id: active },
      over: { id: target },
    } as DragOverEvent),
  );
}
async function end(active: string, target: string) {
  await act(async () =>
    observed.props!.onDragEnd!({
      active: { id: active },
      over: { id: target },
    } as DragEndEvent),
  );
}
const modes = ["chronological", "project", "machine"] as const;
it.each(modes)(
  "shares production drag, nest, detach and pin paths with relocated Team work (%s)",
  async (mode) => {
    const { update, pin } = await mount(mode);
    for (const id of [
      "thr_checkout",
      "thr_nora",
      "example-project-review",
      "example-member-work",
      "example-review",
      "thr_olive",
      "example-native",
      "example-native-project",
      "example-native-child",
    ])
      registered(id);
    await start("thr_checkout");
    await over("thr_checkout", getSidebarThreadRowDroppableId("thr_pricing"));
    expect(
      document
        .querySelector('[data-sidebar-thread-id="thr_pricing"]')!
        .closest('[data-sidebar-nest-target="valid"]'),
    ).not.toBeNull();
    await end("thr_checkout", getSidebarThreadRowDroppableId("thr_pricing"));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          threadId: "thr_checkout",
          parentThreadId: "thr_pricing",
        }),
      ),
    );
    update.mockClear();
    await start("example-review");
    await over("example-review", getSidebarThreadRowDroppableId("thr_olive"));
    await end("example-review", getSidebarThreadRowDroppableId("thr_olive"));
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        threadId: "example-review",
        parentThreadId: "thr_olive",
      }),
    );
    update.mockClear();
    // A Team header is a visual group, never projectId "team:<lead>" or a custom section.
    await start("example-project-review");
    await end("example-project-review", "project:team:thr_web-lead");
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith({
        threadId: "example-project-review",
        parentThreadId: null,
      }),
    );
    update.mockClear();
    // Real BB project guard rejects a Personal chat on a Web Team header.
    await start("example-native");
    await end("example-native", "project:team:thr_web-lead");
    expect(update).not.toHaveBeenCalled();
    await start("example-member-work");
    await end("example-member-work", "pinned");
    await waitFor(() =>
      expect(pin).toHaveBeenCalledWith({ threadId: "example-member-work" }),
    );
  },
);
it.each(modes)(
  "collects member/project/native pins and descendants once in Pinned (%s)",
  async (mode) => {
    const { reorderPinned } = await mount(mode, true, true);
    const ids = [
      "example-member-work",
      "thr_nora",
      "thr_scout",
      "example-review",
      "thr_checkout",
      "example-project-review",
      "example-native",
      "example-native-project",
      "example-native-child",
    ];
    for (const id of ids) {
      const rows = document.querySelectorAll(
        `[data-sidebar-thread-id="${id}"]`,
      );
      expect(rows, id).toHaveLength(1);
      expect(
        screen
          .getByRole("button", { name: "Collapse Pinned section" })
          .closest("[data-sidebar-sticky-group]")!
          .contains(rows[0]!),
        id,
      ).toBe(true);
      expect(rows[0]!.closest(".wb-team-block"), id).toBeNull();
      registered(id);
    }
    await start("example-member-work");
    await end("example-member-work", "example-native");
    await waitFor(() =>
      expect(reorderPinned).toHaveBeenCalledWith(
        expect.objectContaining({ threadId: "example-member-work" }),
      ),
    );
  },
);
it.each(modes)(
  "preserves native nesting and pins with Team disabled (%s)",
  async (mode) => {
    const { update } = await mount(mode, false, true);
    expect(document.querySelector(".wb-team-block")).toBeNull();
    expect(
      document.querySelectorAll(
        '[data-sidebar-thread-id="example-member-work"]',
      ),
    ).toHaveLength(1);
    await start("example-native-child");
    await end(
      "example-native-child",
      getSidebarThreadRowDroppableId("example-native"),
    );
    await waitFor(() =>
      expect(update).toHaveBeenCalledWith(
        expect.objectContaining({
          threadId: "example-native-child",
          parentThreadId: "example-native",
        }),
      ),
    );
  },
);
