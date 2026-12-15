---
name: secure-mcp-connection
description: Connect MCP services with secret URLs safely.
---
# Secure MCP Connection
Connect third-party services exposed as MCP servers when the endpoint URL carries a private access key, without exposing that key in the conversation. Does not repeat or process the secret URL in chat, and does not call a service usable before a real tool call succeeds. For general provider and model setup, use the ai-provider-setup skill instead.

## When to Use
- The person supplies an MCP server URL containing a token, key, or secret query parameter.
- The person says a new service is connected and asks Delio to use it.
- A requested service is absent from the connected server list and must be added.

## Procedure
1. Inspect the URL only enough to identify the service name and confirm it carries a secret; never reproduce the URL or key in a reply, tool argument shown to the person, or note.
2. Tell the person to add the connection themselves in the application: Apps → Serveurs MCP, create a server entry, paste the endpoint there, and name it after the service. Do not ask them to resend the key in chat.
3. Wait for confirmation, then verify by listing connected servers and making a lightweight call to the service (for example listing its models or voices). Report only what the call returned, never the credential.
4. If verification fails, ask the person to recheck the entry in the settings UI; do not retry using the URL from chat and do not invent an endpoint.
5. Once verified, continue the task and keep the secret out of all later messages, prompts, and files.

## Pitfalls
- Do not echo or manipulate a secret-bearing URL in chat, because the key grants access to the person's account and chat is not a safe place for it.
- Do not treat a person's statement that they connected it as proof, because only a successful tool call shows the service is actually usable.
- Do not write the key into a workspace file, script, or memory, because that keeps the credential alive past the connection step.
- Do not declare a service unavailable before checking the connected-server list, because it may already have been added.

## Verification
Confirm the service appears in the connected-server list, a real tool call returns its capabilities, and the secret appears in none of the messages.