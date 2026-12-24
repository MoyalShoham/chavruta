import { readFileSync } from 'node:fs'

const ROOT = decodeURIComponent(import.meta.url)
  .replace(/^file:\/\//, '')
  .replace(/frontend\/src\/test\/.*$/, '')

/** A file of the repository, by its path from the root. The tests hold what is kept in two places
 * (here and on the server) against each other; the frontend's image is built without the server. */
export function repoFile(path: string): string {
  return readFileSync(ROOT + path, 'utf8')
}
