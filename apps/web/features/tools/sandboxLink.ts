// file: apps/web/features/tools/sandboxLink.ts
/**
 * The address that opens the tool sandbox's page with a tool's values filled in (the requester, Dec 3, 2026).
 *
 * The values travel after the `#`, which a browser never sends to a server. The sandbox page (`apps/sandbox-api/src/
 * hostPage.ts`) reads them once and takes them out of the address. The person still presses Open tool there. The secret
 * opens made-up sample data only.
 */

/** What the sandbox page needs to open a tool. */
export interface SandboxLinkValues {
  /** The sandbox's address, as the API answered it. */
  sandboxAddress: string
  /** The tool's own address (its entry URL). */
  toolAddress: string
  clientId: string
  sandboxSecret: string
}

/**
 * Builds the address.
 *
 * @param values - The sandbox, the tool, its client id and a sandbox secret.
 * @returns The sandbox page's address with the values after the `#`.
 */
export function sandboxOpenAddress({ sandboxAddress, toolAddress, clientId, sandboxSecret }: SandboxLinkValues): string {
  const url = new URL('/', sandboxAddress)
  url.hash = new URLSearchParams({ address: toolAddress, clientId, secret: sandboxSecret }).toString()
  return url.toString()
}
