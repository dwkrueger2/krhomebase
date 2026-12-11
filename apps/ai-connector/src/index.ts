// file: apps/ai-connector/src/index.ts
/**
 * Entry point of the `krhomebase-ai-connector` Worker. All routes are in `connector.ts`.
 */
import { handleConnectorRequest } from './connector.ts'
import type { ConnectorEnv } from './forward.ts'

export default {
  fetch(request: Request, env: ConnectorEnv): Promise<Response> {
    return handleConnectorRequest(request, env)
  },
}
