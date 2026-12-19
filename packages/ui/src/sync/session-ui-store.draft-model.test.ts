import { afterEach, beforeEach, describe, expect, test } from "bun:test"
import { createProjectIdFromPath } from "@/lib/projectId"
import { createEmptyDirectoryScopedConfig } from "@/stores/config/directorySnapshots"
import { toDirectoryKey } from "@/stores/config/directories"
import { useConfigStore } from "@/stores/useConfigStore"
import { useDirectoryStore } from "@/stores/useDirectoryStore"
import { useProjectsStore } from "@/stores/useProjectsStore"
import { useSelectionStore } from "@/sync/selection-store"
import { useSessionUIStore } from "@/sync/session-ui-store"

/**
 * Regression for openchamber/openchamber#9028: an unsent new-chat draft has no
 * model selection of its own, so opening another tab overwrites the shared
 * selection and the draft comes back on a different model.
 */

const DIRECTORY = "/workspace/draft-model"
const PROJECT_ID = createProjectIdFromPath(DIRECTORY)

const initialProjects = useProjectsStore.getState()
const initialSelection = useSelectionStore.getState()
const initialConfig = useConfigStore.getState()
const initialDirectory = useDirectoryStore.getState()

const provider = (id: string, models: string[]) => ({
  id,
  name: id,
  models: models.map((modelID) => ({ id: modelID, name: modelID, providerID: id })),
})

const flush = async () => {
  await new Promise((resolve) => setTimeout(resolve, 0))
  await new Promise((resolve) => setTimeout(resolve, 0))
}

beforeEach(() => {
  const providers = [provider("pa", ["ma"]), provider("pb", ["mb"])]
  const directoryKey = toDirectoryKey(DIRECTORY)
  useProjectsStore.setState({
    projects: [{ id: PROJECT_ID, path: DIRECTORY, addedAt: 1, lastOpenedAt: 1, defaultModel: "pb/mb" }],
    activeProjectId: PROJECT_ID,
  })
  useDirectoryStore.setState({ currentDirectory: DIRECTORY, isHomeReady: true })
  useConfigStore.setState({
    providers,
    providersLoaded: true,
    agentsLoaded: true,
    isConnected: false,
    activeDirectoryKey: directoryKey,
    directoryScoped: {
      [directoryKey]: {
        ...createEmptyDirectoryScopedConfig(providers, []),
        currentProviderId: "pb",
        currentModelId: "mb",
      },
    },
  })
  useSelectionStore.setState({ sessionModelSelections: new Map() })
})

afterEach(() => {
  useSessionUIStore.getState().closeNewSessionDraft()
  useProjectsStore.setState(initialProjects, true)
  useSelectionStore.setState(initialSelection, true)
  useConfigStore.setState(initialConfig, true)
  useDirectoryStore.setState(initialDirectory, true)
})

describe("a new session draft keeps its own model", () => {
  test("the model picked in a draft survives a visit to another tab", async () => {
    useSessionUIStore.getState().openNewSessionDraft({ selectedProjectId: PROJECT_ID, directoryOverride: DIRECTORY })
    const draftId = useSessionUIStore.getState().newSessionDraft.workDraftId
    expect(draftId).toBeTruthy()

    // The composer saves the pick for the draft and updates the shared selection.
    useConfigStore.getState().setProvider("pa")
    useConfigStore.getState().setModel("ma")
    useSelectionStore.getState().saveSessionModelSelection(draftId!, "pa", "ma")

    // Another tab restores its own session model into the shared selection.
    useConfigStore.getState().setProvider("pb")
    useConfigStore.getState().setModel("mb")

    // Back to the draft.
    useSessionUIStore.getState().openNewSessionDraft({ selectedProjectId: PROJECT_ID, directoryOverride: DIRECTORY, workDraftId: draftId })
    await flush()

    const config = useConfigStore.getState()
    expect({ provider: config.currentProviderId, model: config.currentModelId }).toEqual({ provider: "pa", model: "ma" })
  })

  test("a draft with no pick of its own still gets the project default", async () => {
    useSessionUIStore.getState().openNewSessionDraft({ selectedProjectId: PROJECT_ID, directoryOverride: DIRECTORY })
    const draftId = useSessionUIStore.getState().newSessionDraft.workDraftId
    expect(draftId).toBeTruthy()

    // Another tab leaves its own model in the shared selection.
    useConfigStore.getState().setProvider("pa")
    useConfigStore.getState().setModel("ma")

    useSessionUIStore.getState().openNewSessionDraft({ selectedProjectId: PROJECT_ID, directoryOverride: DIRECTORY, workDraftId: draftId })
    await flush()

    const config = useConfigStore.getState()
    expect({ provider: config.currentProviderId, model: config.currentModelId }).toEqual({ provider: "pb", model: "mb" })
  })
})
