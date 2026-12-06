/**
 * Which links the assistant may render, shared by the markdown answer and the
 * display blocks. Anything that fails both checks is shown as plain text.
 */

const DOCS_PREFIX = 'https://billpromax.com/docs/';

/** A same-origin app path (`/bills/b1`); `//host` is protocol-relative, not in-app. */
export function isInAppPath(to: string | undefined): to is string {
  return !!to && to.startsWith('/') && !to.startsWith('//');
}

/** A help article on billpromax.com/docs: opens in a new tab. */
export function isDocsUrl(url: string | undefined): url is string {
  return !!url && url.startsWith(DOCS_PREFIX);
}
