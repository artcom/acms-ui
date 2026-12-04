import axios from "axios"

export class MergeConflictError extends Error {
  constructor(message = "Merge conflict", options) {
    super(message, options)
    this.name = "MergeConflictError"
  }
}

function getResponseMessage(response) {
  const { data } = response
  if (typeof data === "string") {
    return data
  }
  // acms-api answers errors as { error: <message> }
  const message = data?.error ?? data?.message
  return typeof message === "string" ? message : ""
}

export function isMergeConflict(error) {
  const response = error?.response
  return response?.status === 500 && getResponseMessage(response).startsWith("Merge conflict")
}

export default class AcmsApi {
  constructor(url, defaultBranch) {
    this.api = axios.create({ baseURL: url })
    console.log("ACMS API URL:", url)
    console.log("ACMS API Default Branch:", defaultBranch)
    this.defaultBranch = defaultBranch
  }

  async queryJson(path, version = this.defaultBranch) {
    const response = await this.api.get(`${version}/${path}`)

    return {
      data: response.data,
      version: response.headers["git-commit-hash"],
    }
  }

  // the head of the default branch with its commit hash, to detect changes made by others
  async queryHead(configPath) {
    return this.queryJson(configPath)
  }

  async queryFiles(path, version = this.defaultBranch) {
    const response = await this.api.get(`${version}/${path}?listFiles=true`)

    return {
      data: response.data,
      version: response.headers["git-commit-hash"],
    }
  }

  async save(files, contentPath, version, updateBranch = this.defaultBranch) {
    try {
      await this.api.put(`${version}/${contentPath}`, { files, updateBranch })
    } catch (error) {
      if (isMergeConflict(error)) {
        throw new MergeConflictError(getResponseMessage(error.response), { cause: error })
      }
      throw error
    }
  }
}
