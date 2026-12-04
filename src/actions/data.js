import {
  getChangedContent,
  getContentFiles,
  selectTemplates,
  getVersion,
  getContentPath,
} from "../selectors"
import { showError } from "./error"
import { resolveTemplates, fixContentTree } from "../utils/content"
import { toFiles } from "../utils/files"

// load everything from the same commit, only falls back to the default branch if the API
// does not expose the commit hash (read-only then, saving needs the hash)
export async function fetchContent(acmsApi, config, commit) {
  const [{ data: unresolvedTemplates }, { data: originalContent }, { data: contentFiles }] =
    await Promise.all([
      acmsApi.queryFiles(config.templatesPath, commit),
      acmsApi.queryJson(config.contentPath, commit),
      acmsApi.queryFiles(config.contentPath, commit),
    ])

  const templates = resolveTemplates(unresolvedTemplates, config.customTypes)
  const changedContent = fixContentTree(originalContent, templates)

  return { originalContent, changedContent, templates, contentFiles }
}

export function loadData(acmsApi, acmsConfigPath) {
  return async (dispatch) => {
    try {
      const { data: config, version: commit } = await acmsApi.queryJson(acmsConfigPath)

      const { originalContent, changedContent, templates, contentFiles } = await fetchContent(
        acmsApi,
        config,
        commit,
      )

      dispatch({
        type: "UPDATE_DATA",
        payload: {
          config,
          originalContent,
          changedContent,
          contentFiles,
          templates,
          version: commit ?? null,
        },
      })
    } catch (error) {
      const details = error.response ? JSON.stringify(error.response, null, 2) : error.stack
      dispatch(showError("Failed to load Data", details))
    }
  }
}

export function searchData(search) {
  return {
    type: "SET_SEARCH",
    payload: {
      search,
    },
  }
}

export function saveData(acmsApi, acmsConfigPath) {
  return async (dispatch, getState) => {
    const state = getState()
    const version = getVersion(state)
    const content = getChangedContent(state)
    const templates = selectTemplates(state)
    const contentPath = getContentPath(state)
    const originalFiles = getContentFiles(state)

    if (!version) {
      dispatch(
        showError(
          "Failed to save Data",
          "Saving needs the commit hash of the loaded content. acms-api must send and expose the " +
            "Git-Commit-Hash header; set SET_CORS_HEADERS=true if the UI runs on another origin.",
        ),
      )
      return
    }

    try {
      dispatch({ type: "START_SAVING" })

      const contentFiles = toFiles(content, templates, originalFiles)
      await acmsApi.save(contentFiles, contentPath, version)

      dispatch(loadData(acmsApi, acmsConfigPath))
    } catch (error) {
      dispatch(showError("Failed to save Data", error.stack))
    }
  }
}
