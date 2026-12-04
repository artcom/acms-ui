import {
  getChangedContent,
  getContentFiles,
  getMergeDialog,
  getOriginalContent,
  getTemplates,
  selectCanApply,
  selectTemplates,
  getVersion,
  getContentPath,
  getTemplatesPath,
} from "../selectors"
import { showError } from "./error"
import { MergeConflictError } from "../apis/acmsApi"
import resolveConfig from "../resolveConfig"
import { resolveTemplates, fixContentTree } from "../utils/content"
import {
  reasonsForDropped,
  reasonsForMovedContent,
  reasonsForUnmergeable,
} from "../utils/changeReasons"
import { toFiles } from "../utils/files"
import { describePath } from "../utils/pathLabels"
import { listLocalChanges } from "../utils/localChanges"
import { applyChoices, finalizeMerge, prepareMerge } from "../utils/saveMerge"
import { storeUnsavedChanges, toExportJson, unsavedChangesKey } from "../utils/unsavedChanges"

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

// replaces the loaded content and my edits with the content of a commit
function updateData(config, { originalContent, changedContent, templates, contentFiles }, commit) {
  return {
    type: "UPDATE_DATA",
    payload: {
      config,
      originalContent,
      changedContent,
      contentFiles,
      templates,
      version: commit ?? null,
    },
  }
}

export function loadData(acmsApi, acmsConfigPath) {
  return async (dispatch) => {
    try {
      const { data: config, version: commit } = await acmsApi.queryJson(acmsConfigPath)

      const content = await fetchContent(acmsApi, config, commit)

      dispatch(updateData(config, content, commit))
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

const MAX_SAVE_ATTEMPTS = 3
const SAVE_ERROR = "Failed to save Data"
export const MERGE_NOTICE = "Saved. Changes made by other users were added."

// outcomes of the head check before a PUT
const HEAD_UNCHANGED = "unchanged"
const HEAD_MERGED = "merged"
const SAVE_STOPPED = "stopped"

export function saveData(acmsApi, acmsConfigPath) {
  return async (dispatch, getState) => {
    if (!getVersion(getState())) {
      dispatch(
        showError(
          SAVE_ERROR,
          "Saving needs the commit hash of the loaded content. acms-api must send and expose the " +
            "Git-Commit-Hash header; set SET_CORS_HEADERS=true if the UI runs on another origin.",
        ),
      )
      return
    }

    dispatch({ type: "START_SAVING" })
    await saveWithMerge(acmsApi, acmsConfigPath, dispatch, getState, false)
  }
}

// applies the conflict choices to the pending merge and saves it on top of the head it came from
export function applyMerge(acmsApi, acmsConfigPath) {
  return async (dispatch, getState) => {
    const state = getState()
    if (!selectCanApply(state)) {
      return
    }

    try {
      const { conflicts, choices, pending } = getMergeDialog(state)
      const merged = applyChoices(pending.merged, conflicts, choices)
      if (finishMerge(dispatch, state, merged, pending) === SAVE_STOPPED) {
        return
      }
    } catch (error) {
      dispatch(showError(SAVE_ERROR, error.stack))
      return
    }

    dispatch({ type: "CLOSE_MERGE_DIALOG" })
    dispatch({ type: "START_SAVING" })
    await saveWithMerge(acmsApi, acmsConfigPath, dispatch, getState, true)
  }
}

// closes a merge dialog, the loaded content and my edits stay as they are
export function cancelMerge() {
  return { type: "CLOSE_MERGE_DIALOG" }
}

export function hideNotice() {
  return { type: "HIDE_NOTICE" }
}

/*
  Saves the state on top of the newest head: merges onto it first if it moved and retries from the
  new head when the API answers with a merge conflict, at most MAX_SAVE_ATTEMPTS PUTs.
*/
async function saveWithMerge(acmsApi, acmsConfigPath, dispatch, getState, alreadyMerged) {
  let merged = alreadyMerged

  try {
    for (let attempt = 1; attempt <= MAX_SAVE_ATTEMPTS; attempt++) {
      const outcome = await mergeWithHead(acmsApi, acmsConfigPath, dispatch, getState)
      if (outcome === SAVE_STOPPED) {
        return
      }
      merged = merged || outcome === HEAD_MERGED

      try {
        await put(acmsApi, getState())
      } catch (error) {
        if (error instanceof MergeConflictError && attempt < MAX_SAVE_ATTEMPTS) {
          continue
        }
        throw error
      }

      if (merged) {
        dispatch({ type: "SHOW_NOTICE", payload: { message: MERGE_NOTICE } })
      }
      dispatch(loadData(acmsApi, acmsConfigPath))
      return
    }
  } catch (error) {
    dispatch(showError(SAVE_ERROR, error.stack))
  }
}

/*
  The state is read only after the last await: from there on to the MERGE_DATA or dialog dispatch
  everything runs synchronously, so edits made while the head loads are part of the merge.
*/
async function mergeWithHead(acmsApi, acmsConfigPath, dispatch, getState) {
  const { data: headConfig, version: head } = await acmsApi.queryHead(acmsConfigPath)

  if (!head) {
    throw new Error(
      "The head of the content has no commit hash. acms-api must send and expose the " +
        "Git-Commit-Hash header.",
    )
  }

  if (head === getVersion(getState())) {
    return HEAD_UNCHANGED
  }

  const resolvedHeadConfig = resolveConfig(headConfig)
  const loadedState = getState()
  if (
    resolvedHeadConfig.contentPath !== getContentPath(loadedState) ||
    resolvedHeadConfig.templatesPath !== getTemplatesPath(loadedState)
  ) {
    // put() saves to the loaded paths, merged content would overwrite the old path
    const originalContent = fixContentTree(
      getOriginalContent(loadedState),
      getTemplates(loadedState),
    )
    const changedContent = getChangedContent(loadedState)
    const changes = listLocalChanges(originalContent, changedContent)
    if (changes.length === 0) {
      // nothing to save, taking over the head is all that is left
      const headContent = await fetchContent(acmsApi, resolvedHeadConfig, head)

      // UPDATE_DATA replaces my edits, so an edit made while the head loaded must not be lost
      const state = getState()
      if (getChangedContent(state) === changedContent) {
        dispatch(updateData(headConfig, headContent, head))
      } else {
        const editedChanges = listLocalChanges(originalContent, getChangedContent(state))
        openFallbackDialog(dispatch, state, editedChanges, reasonsForMovedContent(editedChanges))
      }
      return SAVE_STOPPED
    }
    openFallbackDialog(dispatch, loadedState, changes, reasonsForMovedContent(changes))
    return SAVE_STOPPED
  }

  const theirs = await fetchContent(acmsApi, resolvedHeadConfig, head)

  const state = getState()
  if (head === getVersion(state)) {
    return HEAD_UNCHANGED
  }

  const { merged, conflicts, unmergeable, changes } = prepareMerge({
    original: getOriginalContent(state),
    changed: getChangedContent(state),
    templates: getTemplates(state),
    theirsOriginal: theirs.originalContent,
    theirTemplates: theirs.templates,
  })

  if (unmergeable.length > 0) {
    openFallbackDialog(dispatch, state, changes, reasonsForUnmergeable(changes, unmergeable))
    return SAVE_STOPPED
  }

  if (conflicts.length > 0) {
    dispatch({
      type: "OPEN_CONFLICT_DIALOG",
      payload: {
        conflicts,
        ...describePaths(
          merged,
          theirs.templates,
          conflicts.map(({ path }) => path),
        ),
        pending: { head, theirs, changes, merged },
      },
    })
    return SAVE_STOPPED
  }

  return finishMerge(dispatch, state, merged, { head, theirs, changes })
}

// fixes the merged content and takes it over, unless the fixer would drop one of my changes
function finishMerge(dispatch, state, merged, { head, theirs, changes }) {
  const { content, dropped } = finalizeMerge(merged, theirs.templates, changes)

  if (dropped.length > 0) {
    openFallbackDialog(dispatch, state, changes, reasonsForDropped(changes, dropped))
    return SAVE_STOPPED
  }

  dispatch({
    type: "MERGE_DATA",
    payload: {
      originalContent: theirs.originalContent,
      changedContent: content,
      version: head,
      templates: theirs.templates,
      contentFiles: theirs.contentFiles,
    },
  })
  return HEAD_MERGED
}

// the copy is stored before the dialog opens, so my changes survive a reload from the dialog
function openFallbackDialog(dispatch, state, changes, reasons) {
  const contentPath = getContentPath(state)
  const json = toExportJson({ contentPath, version: getVersion(state), changes })
  const stored = storeUnsavedChanges(getLocalStorage(), unsavedChangesKey(contentPath), json)

  const described = describePaths(
    getChangedContent(state),
    getTemplates(state),
    changes.map(({ path }) => path),
  )

  dispatch({
    type: "OPEN_FALLBACK_DIALOG",
    payload: { changes, json, stored, reasons, ...described },
  })
}

// `{ labels, fields }`, one entry per path: how the page names it and its field definition
function describePaths(content, templates, paths) {
  const described = paths.map((path) => describePath(content, templates, path))
  return {
    labels: described.map(({ labels }) => labels),
    fields: described.map(({ field }) => field),
  }
}

// reading localStorage throws when the browser blocks storage
function getLocalStorage() {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

async function put(acmsApi, state) {
  const contentFiles = toFiles(
    getChangedContent(state),
    selectTemplates(state),
    getContentFiles(state),
  )
  await acmsApi.save(contentFiles, getContentPath(state), getVersion(state))
}
