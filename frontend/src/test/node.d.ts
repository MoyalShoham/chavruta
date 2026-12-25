/** The one thing the tests take from Node: reading a file of the repository. */
declare module 'node:fs' {
  export function readFileSync(path: string, encoding: 'utf8'): string
}
