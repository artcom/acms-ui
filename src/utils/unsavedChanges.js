// one key per content path, so a later unmergeable save of the same content overwrites the copy
export function unsavedChangesKey(contentPath) {
  return `acms-ui:unsaved-changes:${contentPath}`
}

// `changes` as listed by `listLocalChanges`, absent values (`undefined`) are left out
export function toExportJson({ contentPath, version, changes }) {
  return JSON.stringify(
    {
      contentPath,
      version,
      changes: changes.map(({ path, before, after }) => ({ path, before, after })),
    },
    null,
    2,
  )
}

// returns whether the copy was written, a missing or failing storage must not break the caller
export function storeUnsavedChanges(storage, key, json) {
  try {
    storage.setItem(key, json)
    return true
  } catch {
    return false
  }
}
