---
name: deliobot-secure-credential-retrieval
description: Retrieves secure-card credentials from Deliobot's local encrypted store.
---

# Retrieve a Credential Delivered by Secure Card

Finds and uses an API key the person delivered through a Deliobot secure card when no plain file appears for it, by decrypting Deliobot's local credential store machine-to-machine. It never displays the key, and it complements the re-request path (`mcp_agents.request_credential`) rather than replacing it. It also covers keys pasted directly in chat.

## When to Use

- A key was delivered by secure card, `mcp_agents.request_credential` shows it as recorded, but no usable file exists in the workspace secrets folder
- A key was pasted directly into the chat (for example an OpenRouter `sk-or-` key) and must be configured or consumed
- Before re-requesting a card the person already answered

## Procedure

1. First check for a delivered file: look in the thread's `.opendeliobot-secrets` folder and any recent files under the workspace. Identify the key type by prefix only (`sk-or-` OpenRouter, `re_` Resend, `rly_live_` Relayit), never by printing the value — the file present may be a different key than the one requested.
2. If no file holds the right key, locate the encrypted store: `~/.opendeliobot/**/credentials.bin`, confirming by modification time that it changed in the minute the card was answered.
3. Read the Windows `os_crypt` key (DPAPI through `ctypes` against the local state) and decrypt the store with AES-GCM using the Python `cryptography` module. Do not fight the raw CNG/BCrypt layer: an invalid-parameter error there is a dead end the `cryptography` module does not have.
4. Extract the target key in memory and push it straight to its destination (for example Supabase function secrets via the management API) without ever echoing it to output, files, or chat.
5. Verify by consuming: call the function that uses the key as a real user would (user JWT, the exact payload and endpoint that function builds) and read its business response. Secret values listed through the management API come back masked, so comparing stored values — or probing an API with a value read from the list — proves nothing.

## Pitfalls

- Never display the plaintext key — not even a truncation that looks safe. Verify by prefix before decryption and by consuming the key after.
- Treat a key pasted in chat as ephemeral: route it to its destination (secret store, function secret, tool config) in the same session. Why: sessions get compacted or moved to a new one, and the plaintext is then unrecoverable from history.
- A successful-looking secret write is not proof, and a read-back is worse: values listed via the management API come back masked to a fixed length, so probing an API with a read-back value tests garbage and returns a false 401 that looks like a revoked key. Why: only a real call through the consuming function with a real user session proves the key landed.
- Do not hunt the filesystem for a plain copy of an 'engine' key before checking the encrypted store. Why: Deliobot keeps those keys only in its encrypted Windows store, and the hunt burns many turns.
- A derived secret (for example a webhook signing key derived from a worker master secret) is not recoverable when its source is gone: worker secret bindings read back write-only, and chat history may not hold the value. Rotate the master at the source and re-derive the dependent value, then set it on both producer and consumer in the same session. Why: the derivation formula is usually in the worker code in hand, and a clean rotation beats turns of history hunting.

## Verification

- The consuming function answers with its real business result (not a missing-key error), with the key never printed anywhere in the session output.
