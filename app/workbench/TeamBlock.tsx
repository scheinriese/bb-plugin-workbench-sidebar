import { useBbNavigate } from "@get-bb/plugin-sdk/app";
import { useAtom, useAtomValue } from "jotai";
import { useTeamIndex, useTeamState } from "./BoatState.js";
import {
  collapsedThreadIdsAtom,
  teamCollapsedAtom,
  calmFacesAtom,
  sidebarHiddenGroupsAtom,
  sidebarSectionOrderAtom,
} from "../preferences/atoms.js";
import { ProjectRow, ProjectThreadTree } from "../list/ProjectRow.js";
import type { SidebarProject } from "../model/use-sidebar-data.js";
import type { SidebarThread } from "../model/sidebar-thread.js";
import { ThreadRow, type ThreadRowOptions } from "../rows/ThreadRow.js";
import { useEffect, type ComponentProps } from "react";
import { TeamAvatar } from "./TeamAvatar.js";
import {
  ThreadListVisibility,
  ThreadListVisibilityGroupScope,
  ThreadListMore,
} from "../list/ThreadListVisibility.js";
import {
  teamSectionId,
  compareTeamMembers,
  TEAM_CHIEF_PARENT_KEY,
  TEAM_MEMBERS_PARENT_KEY,
} from "./team.js";
import type { TeamSidebarDto } from "../../shared/boat-sidebar.js";
import type { SidebarSectionId } from "../model/sidebar-section-id.js";

const TEAM_TODAY_HREF = "/plugins/boat/cloud-agents";
const CHIEF_LINK_ROW_OPTIONS: ThreadRowOptions = {
  kind: "default",
  depth: 0,
  isCompact: false,
};

export function TeamBlock({
  projects,
  memberOrder,
  chief,
  chiefPinned = false,
  threads,
  treeProps,
  onNavigate,
  onCreateProjectThread,
}: {
  onCreateProjectThread?: (id: string) => void;
  memberOrder?: readonly string[];
  projects: readonly {
    project: SidebarProject;
    teamProject: TeamSidebarDto["projects"][number];
    leadThreadIds: readonly string[];
  }[];
  /** The chief's home thread, resolved before Pinned removes any placement. */
  chief?: SidebarThread;
  /** Pinned owns a pinned chief's drag identity; the tile then only links. */
  chiefPinned?: boolean;
  /** Member placements, already excluding pinned threads. */
  threads: readonly SidebarThread[];
  treeProps: Omit<ComponentProps<typeof ProjectThreadTree>, "threadListState">;
  onNavigate?: () => void;
}) {
  const navigate = useBbNavigate();
  const team = useTeamState();
  const index = useTeamIndex();
  useEffect(() => {
    if (!team?.enabled) return;
    const update = () =>
      document.documentElement.toggleAttribute(
        "data-wb-team-motion-paused",
        document.hidden || !document.hasFocus(),
      );
    update();
    window.addEventListener("focus", update);
    window.addEventListener("blur", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.removeEventListener("focus", update);
      window.removeEventListener("blur", update);
      document.removeEventListener("visibilitychange", update);
      document.documentElement.removeAttribute("data-wb-team-motion-paused");
    };
  }, [team?.enabled]);
  const [collapsedLeads, setCollapsedLeads] = useAtom(collapsedThreadIdsAtom);
  const [collapsed, setCollapsed] = useAtom(teamCollapsedAtom);
  const calm = useAtomValue(calmFacesAtom);
  const hidden = useAtomValue(sidebarHiddenGroupsAtom);
  const [projectOrder, setProjectOrder] = useAtom(sidebarSectionOrderAtom);
  if (!team?.enabled) return null;
  const members = threads.filter((t) => t.id !== team.lead?.threadId);
  const compareThreads = compareTeamMembers(team, memberOrder);
  const docked = index.dock;
  const renderProject = (
    { project, teamProject, leadThreadIds }: (typeof projects)[number],
    close?: () => void,
  ) => (
    <ProjectRow
      {...treeProps}
      project={project}
      teamProject={teamProject}
      threadListState={{ status: "ready", threads: project.threads }}
      onCreateProjectThread={onCreateProjectThread}
      onProjectSelect={() => {
        close?.();
        onNavigate?.();
      }}
      isActive={false}
      isCollapsed={leadThreadIds.some((id) => collapsedLeads.includes(id))}
      onToggleProjectCollapsed={() =>
        setCollapsedLeads((current) =>
          leadThreadIds.some((id) => current.includes(id))
            ? current.filter((id) => !leadThreadIds.includes(id))
            : [...current, ...leadThreadIds],
        )
      }
    />
  );
  const orderedProjects = [...projects].sort((a, b) => {
    const rank = (id: string) => {
      const i = projectOrder.indexOf(teamSectionId(id));
      return i < 0 ? 10000 : i;
    };
    return rank(a.teamProject.leadThreadId) - rank(b.teamProject.leadThreadId);
  });
  const sectionOrder: SidebarSectionId[] = orderedProjects.map((p) =>
    teamSectionId(p.teamProject.leadThreadId),
  );
  return (
    <ThreadListVisibility
      groups={orderedProjects.map((p) => ({
        id: teamSectionId(p.teamProject.leadThreadId),
        title: p.project.name,
        threads: p.project.threads,
        renderContent: (close) => renderProject(p, close),
      }))}
      label="Team projects"
      order={sectionOrder}
      selectedThreadId={treeProps.selectedThreadId}
      onOrderChange={(order) =>
        setProjectOrder((current) => [
          ...order,
          ...current.filter(
            (id) => !sectionOrder.includes(id as SidebarSectionId),
          ),
        ])
      }
    >
      <section className="wb-team-block" aria-label="Team">
        {(chief !== undefined || team.yourMove.count > 0) && (
          <div
            className="wb-chief-tile"
            data-has-count={team.yourMove.count > 0 || undefined}
          >
            {chief === undefined ? (
              <ChiefUnavailableLink lead={team.lead} onNavigate={onNavigate} />
            ) : chiefPinned ? (
              // Her Pinned row owns the drag and nest-drop registrations for
              // this thread id; this copy stays a plain link so they never
              // collide in the shared DndContext.
              <div className="relative wb-tree-stack">
                <ThreadRow
                  thread={chief}
                  crossProjectId={null}
                  isActive={treeProps.selectedThreadId === chief.id}
                  onProjectSelect={treeProps.onProjectSelect}
                  options={CHIEF_LINK_ROW_OPTIONS}
                />
              </div>
            ) : (
              <ProjectThreadTree
                {...treeProps}
                dndParentKey={TEAM_CHIEF_PARENT_KEY}
                sortableParentKey={TEAM_CHIEF_PARENT_KEY}
                threadListState={{ status: "ready", threads: [chief] }}
              />
            )}
            {team.yourMove.count > 0 && (
              <div className="wb-chief-trailing">
                <a
                  className="wb-your-move"
                  href={TEAM_TODAY_HREF}
                  onClick={(event) => {
                    event.preventDefault();
                    navigate.toPluginPanel("cloud-agents", {
                      subPath: "",
                    });
                    onNavigate?.();
                  }}
                  aria-label={`${team.yourMove.count} need you. Open Team Today`}
                  title={`${team.yourMove.overdue} overdue · ${team.yourMove.confirm} need confirmation`}
                >
                  <span key={team.yourMove.count}>
                    {team.yourMove.count > 99 ? "99+" : team.yourMove.count}
                  </span>
                </a>
              </div>
            )}
            {!calm && team.yourMove.count > 0 && docked.length > 0 && (
              <div
                className="wb-chief-dock-row"
                aria-label="Members waiting for you"
              >
                <span
                  className="wb-team-dock"
                  aria-hidden="true"
                  style={{
                    width: docked.length ? 18 + 10 * (docked.length - 1) : 0,
                  }}
                >
                  {docked.map((m, i) => (
                    <span key={m.memberId} style={{ left: i * 10 }}>
                      <TeamAvatar member={m} badge={false} />
                    </span>
                  ))}
                </span>
                {index.dockOverflow > 0 && (
                  <span className="wb-dock-overflow">
                    +{index.dockOverflow}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
        {members.length > 0 && (
          <>
            <button
              type="button"
              className="wb-team-heading"
              onClick={() => setCollapsed(!collapsed)}
              aria-expanded={!collapsed}
              aria-controls="wb-team-members"
            >
              Team <span aria-hidden="true">{collapsed ? "›" : "⌄"}</span>
            </button>
            {!collapsed && (
              <div id="wb-team-members">
                <ProjectThreadTree
                  {...treeProps}
                  dndParentKey={TEAM_MEMBERS_PARENT_KEY}
                  sortableParentKey={TEAM_MEMBERS_PARENT_KEY}
                  compareThreads={compareThreads}
                  threadListState={{ status: "ready", threads: members }}
                />
              </div>
            )}
          </>
        )}
        {orderedProjects
          .filter(
            (p) => !hidden.includes(teamSectionId(p.teamProject.leadThreadId)),
          )
          .map((project) => (
            <div
              className="wb-team-project"
              key={project.teamProject.leadThreadId}
              data-team-project-lead={project.teamProject.leadThreadId}
            >
              <ThreadListVisibilityGroupScope
                id={teamSectionId(project.teamProject.leadThreadId)}
              >
                {renderProject(project)}
              </ThreadListVisibilityGroupScope>
            </div>
          ))}
        <ThreadListMore />
      </section>
    </ThreadListVisibility>
  );
}

/** Shown while the chief's home thread is not in the sidebar data. It still
 * opens her chat when the producer names it, otherwise Team Today. */
function ChiefUnavailableLink({
  lead,
  onNavigate,
}: {
  lead: TeamSidebarDto["lead"];
  onNavigate?: () => void;
}) {
  const navigate = useBbNavigate();
  return (
    <a
      className="wb-chief-unavailable"
      href={
        lead
          ? `/projects/${encodeURIComponent(lead.bbProjectId)}/threads/${encodeURIComponent(lead.threadId)}`
          : TEAM_TODAY_HREF
      }
      onClick={(event) => {
        event.preventDefault();
        if (lead) navigate.toThread(lead.threadId);
        else navigate.toPluginPanel("cloud-agents", { subPath: "" });
        onNavigate?.();
      }}
      aria-label={
        lead ? `Open ${lead.name}, chief of staff` : "Open Team Today"
      }
    >
      {lead?.name ?? "Team"}
      <span>Your move</span>
    </a>
  );
}
