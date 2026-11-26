---
title: "What's new in 1.3"
description: "Changes in the Encedo HEM API from firmware 1.2.2 to 1.3.1 that integrators need to know before upgrading."
---

This page is for integrators moving from firmware **1.2.2** to **1.3.1**. It lists the new endpoints, the changes that can break an existing client, the new key types and modes, the new audit log format and other notable changes, and closes with the changes between 1.3.0 and 1.3.1. The 1.2.2 documentation remains available through the version selector. Each item links to the page that documents it in full.

:::warning Upgrading erases the usable key storage
A key storage written by an earlier firmware (1.2.2 or 1.3.0) **cannot be read by 1.3.1**. The storage format changed and there is no migration. After the upgrade the stored keys cannot be used, including the TLS key and certificate, so HTTPS is not available until the device is set up again. Wipe the device ([`POST /api/system/config` with `wipeout`](../reference/api-reference/system/configuration.mdx#wipe-the-device); `auth/token` and `POST /api/system/config` work over plain HTTP, and since 1.3.1 the wipe also works in a self-test failure state), then [initialise](../reference/api-reference/authorization/initialisation.mdx#postAuthInit) it again.

Before the upgrade:

- decrypt or unwrap anything that only the device keys can recover;
- record the public keys and KIDs your systems rely on, because new keys will have new KIDs;
- download the audit log files and record the 1.2.2 log key from `GET /api/logger/key`, because files written by 1.2.2 use the old format and verify only against that key;
- plan to pair external authenticators again and to issue new certificates for the new keys.
:::

## New endpoints

| Endpoint | Purpose |
|---|---|
| [`GET /api/crypto/random`, `GET /api/crypto/random/{n}`](../reference/api-reference/cryptography-operations/random.mdx#getCryptoRandom) | 1..8192 random bytes (default 32) from the device DRBG, seeded from the TRNG. HTTPS only. No token on a device that is not initialised; any valid token once it is initialised. |
| [`POST /api/crypto/kdf`](../reference/api-reference/cryptography-operations/kdf.mdx#postCryptoKdf) | HKDF (RFC 5869) or the NIST SP 800-108 counter-mode KDF from a stored HMAC key, with the output returned to the caller (`keymgmt/derive` keeps the result as a new key). |
| [`POST /api/crypto/hmac/otp`](../reference/api-reference/cryptography-operations/otp.mdx#postCryptoHmacOtp) | HOTP / TOTP codes from a stored `SHA1` key. |
| [`POST /api/crypto/pqc/xwing/encaps`](../reference/api-reference/cryptography-operations/post-quantum-cryptography/x-wing.mdx#postCryptoPqcXwingEncaps), [`/decaps`](../reference/api-reference/cryptography-operations/post-quantum-cryptography/x-wing.mdx#postCryptoPqcXwingDecaps) | X-Wing hybrid KEM (ML-KEM-768 + X25519). The token needs `keymgmt:use:` for both keys. |
| [`POST /api/crypto/hpke/seal`](../reference/api-reference/cryptography-operations/hpke.mdx#postCryptoHpkeSeal), [`/open`](../reference/api-reference/cryptography-operations/hpke.mdx#postCryptoHpkeOpen) | HPKE (RFC 9180). The recipient can be a stored key or a raw public key. |
| [`GET /api/system/defrag/check`](../reference/api-reference/system/storage-reclaim.mdx#getSystemDefragCheck), [`/start`](../reference/api-reference/system/storage-reclaim.mdx#getSystemDefragStart) | Key storage reclaim (defragmentation): a dry run, and a reclaim that runs at the next boot. Scope `system:config`. |
| [`POST /api/system/config/attestation`](../reference/api-reference/system/attestation.mdx#postSystemConfigAttestation) | Signed attestation of the device and, optionally, of one key with a proof of possession, plus the login context of the caller (block `auth`). |
| [`GET /api/system/config/attestation/{nonce}`](../reference/api-reference/system/attestation.mdx#getSystemConfigAttestationNonce) | Device attestation bound to a caller nonce. The GET and POST attestation endpoints now also work on the EPA. |
| [`GET /api/logger/key/{nonce}`](../reference/api-reference/audit-log.mdx#getLoggerKeyNonce) | Challenge-response proof that the device holds the log key. |
| [`GET /api/logger/list/{offset}/{limit}`](../reference/api-reference/audit-log.mdx#getLoggerListOffsetLimit) | Paged log file list. `list` and `list/{offset}` already existed. |
| [`GET /api/keymgmt/list/{offset}/{limit}/pubkey`](../reference/api-reference/key-management/list-the-keys.mdx#getKeymgmtListOffsetLimitPubkey) | Key list with public keys. This needs the device policy `pubkey_in_list`; without the policy the segment is accepted and has no effect. |

No endpoint of 1.2.2 was removed.

## Changes that can break clients

### Strict base64

All base64 input is now **strict** (RFC 4648 section 4): standard alphabet only (`-` and `_` are refused), length a multiple of 4, `=` padding only at the end, canonical (the unused bits of the last character must be zero, so `Zh==` is refused), and no whitespace. Any other input gets **400**. 1.2.2 also accepted the URL-safe alphabet and unpadded input. Inside the signed auth request JWTs some claims answer 401 or 406 instead; see each operation. Certificates from the Encedo backend (the check-in `newcrt`, the PPA provisioning `crt`) may still contain line breaks. base64url is used only inside JWT segments, for the optional nonce path segments and in the audit log line fields. Details: [Encoding](protocol.md#encoding).

### Tokens and scopes

- **Exact scope match.** The required scope is now compared **exactly** with the token scope. 1.2.2 used a prefix match for all scopes except `keymgmt:use:<kid>`. The only prefix match left is `storage:disk`, whose disk number and `:ro` / `:rw` suffix are read from the value. A `keymgmt:use:<kid>` scope must spell the KID exactly as the request does (the comparison is case-sensitive).
- **Several scopes per token.** `scope` in `POST /api/auth/token` and `POST /api/auth/ext/request` may be a string or an array of 1..8 strings (no duplicates, at most one `storage:*` value). Each value must be a known scope of at most 44 characters, otherwise **400**. The issued token keeps the type that was requested, so a client that reads the `scope` claim must accept an array. The full list is under [Users, roles and access scope](general-information.md#users-roles-and-access-scope).
- **Token lifetime.** A token lives until the `exp` of the signed request, capped at 12 h. Without `exp` the token lives 5 minutes. `exp` set to `0`, or any other value of 0 or less except `-1`, counts as already expired and gets **401**. The 1.2.2 reference described `0` as the 8 h default, so send an explicit `exp`. The `auth/init` token still lives 8 h. See [Bearer token (JWT)](general-information.md#bearer-token-jwt).
- **Token validation.** A bearer token longer than 2048 characters, a token without `sub` or with an empty `scope`, and a token whose JWT header has an `ecdh` member are refused with **401**. Every 401 carries `WWW-Authenticate: Bearer realm="hem"` and closes the connection.
- **Single-use nonces.** The `jti` of a signed request is accepted once, within an age window. Fetch a new challenge for every login.
- **External authenticators.** The `ctx` of [`ext/request`](../reference/api-reference/authorization/external-authenticator/authentication.mdx#postAuthExtRequest) is bound into its `jti`: the `authreply` must carry the same `ctx`, otherwise `ext/token` answers 401.
- **Scope changes per endpoint.** The upload routes (`upload_fw`, `upload_ui`) accept `system:config` as well as `system:upgrade`. [`GET /api/system/selftest`](../reference/api-reference/system/self-test.mdx#getSystemSelftest) on an initialised device needs the scope `system:config` (the 1.2.2 documentation accepted any valid token). The full table is under [Access matrix](general-information.md#access-matrix).

### Signatures and verification results

- **ECDSA signatures are raw `r || s`** (IEEE P1363, the JWS ES256/384/512 and WebCrypto format), each half zero-padded to the curve size: 64 B for P-256 and secp256k1, 96 B for P-384, 132 B for P-521. This applies to [`exdsa/sign`](../reference/api-reference/cryptography-operations/exdsa.mdx#postCryptoExdsaSign), to [`exdsa/verify`](../reference/api-reference/cryptography-operations/exdsa.mdx#postCryptoExdsaVerify) (a DER signature has the wrong length and gets 400) and to the signature of the `genuine` token. Convert DER signatures on the client side.
- **Verify endpoints return a result field.** `hmac/verify`, `exdsa/verify` and `pqc/mldsa/verify` answer **200** with `{"verified": true}` or `{"verified": false}`. The 1.2.2 reference gave 200 with an empty body for a valid signature or MAC and 406 for one that did not verify. A busy ML-DSA engine is 409.

### Encryption, key wrap and ECDH

- **`ctx` was renamed to `hkdf_ctx`** in `cipher/encrypt`, `decrypt`, `wrap` and `unwrap`, and the optional `hkdf_salt` was added. A `ctx` field is now ignored. With an ECDH-derived key the HKDF info is `encedo-encrypt:v1:<alg>:` with `<alg>` in lower case, e.g. `aes256-gcm` (cipher) or `encedo-wrap:v1:aes<bits>:` (wrap), followed by `hkdf_ctx`. 1.2.2 used `encedo-aes` and `encedo-kek`, so a peer that derives the same key off the device must use the new labels. See [Encryption and decryption](../reference/api-reference/cryptography-operations/encryption/encryption-decryption.mdx#postCryptoCipherEncrypt).
- **AES-ECB was removed:** `AES*-ECB` gets 400. The algorithms are `AES128/192/256-CBC`, `AES128/192/256-GCM` and the new `CHACHA20-POLY1305`.
- **IV and padding.** GCM now uses a 12-byte IV (1.2.2: 16 bytes). Decryption still accepts a 16-byte GCM IV for older ciphertexts, and `iv` is required in `cipher/decrypt`. CBC padding is checked in full, and bad padding gets 406.
- **Stored AES keys.** With a stored AES key, `alg` must match the key size, otherwise 400.
- **Raw ECDH secret.** [`crypto/ecdh`](../reference/api-reference/cryptography-operations/ecdh.mdx#postCryptoEcdh) without `alg` returns the raw shared secret only when the device has the policy `raw_ecdh_enabled` or the key was created or derived with mode `ECDH_RAW` / `ECDH_RAW,ExDSA`. Otherwise it answers **403**. 1.2.2 always returned it. Prefer `alg` with a digest or one of the new `HKDF-SHA2-*` values.
- **Reserved prefix.** An `hkdf_ctx` (or the `info` of `crypto/kdf`) whose decoded value starts with `encedo-` gets 400.

### Status codes

The status codes were cleaned up: not found is **404**, a device state is **409**, and a known field of the wrong JSON type is **400**. Examples of codes a 1.2.2 client may test for:

| Situation | 1.2.2 | 1.3.1 |
|---|---|---|
| POST with `Content-Length: 0` | 411 | 400 |
| `Transfer-Encoding` header (chunked body) | not documented | 501, connection closed |
| Malformed or conflicting `Content-Length` | not documented | 400, connection closed |
| `GET /api/auth/init` on an initialised device | 406 | 409 |
| `config/provisioning` on an initialised device | 403 | 409 |
| `install_fw` without a successfully checked image | 406 | 409 |
| `keymgmt/list` or `keymgmt/search` with the key storage not ready | 406 / 410 | 500 |
| `storage/unlock` / `lock` with a disk number not on this device | 406 | 403 |
| `logger/list/{offset}` with a non-digit offset | 406 | 400 |
| `GET /api/logger/{file}` with a malformed id | 404 | 400 |
| `GET /api/logger/{file}` for the file of the current session | 406 | 409 |
| MAC or signature that does not verify | 406 | 200 with `verified: false` |
| `crypto/hmac/hash` over plain HTTP | 409 | 418 |
| Device soft-bricked by a check-in (action `B`) | not documented | 503 |

While software is installed or (PPA) the disks are being formatted, every `/api/` endpoint except `GET /api/system/status` and `GET /api/system/version` answers **409** (during an install, `upgrade/check_fw` and `check_ui` still report their check state). All codes are described under [Status codes](general-information.md#status-codes).

### HTTP layer

- **CORS.** A preflight now allows only the request headers `Content-Type`, `Authorization` and `X-Request-ID`, plus `Content-Disposition` on the PPA. A browser client that sends `Cache-Control`, `Pragma` or `Expires` fails the preflight. `Access-Control-Allow-Credentials` is no longer sent. Allow-list entries are compared with the whole `host[:port]` of the origin, a refused origin is not echoed, and accepted replies carry `Vary: Origin`. The PPA answers Private Network Access preflights. See [CORS](protocol.md#cors).
- **Keep-alive** is honoured when the request asks for it (1.2.2 always closed the connection). Header names and the `Content-Type` value are matched case-insensitively. See [Keep-alive](protocol.md#keep-alive).
- **Response headers.** Every reply carries `X-Content-Type-Options: nosniff`. A valid `X-Request-ID` is echoed. HSTS uses `max-age=15552000` (6 months) and is still off by factory default.
- **DoS protection** is on by factory default (2 s for the whole header block). A client that opens a connection and sends the request slowly is dropped without a reply.
- **Upload file names.** `upload_fw` accepts only `firmware.bin` or `firmware.hex`, and `upload_ui` only `webroot.tar` (case-insensitive). A wrong name or size is answered with 400 / 413 instead of no reply, and an upload while an install or a check is running gets 409.
- **Limits added in 1.3.1:** at most 128 structural JSON tokens and 8 levels of nesting per body, an `Origin` of at most 256 characters, no folded header lines, and deadlines for the TLS handshake (15 s), the request headers (15 s) and the body (15 s, plus 1 s per 32 KB for uploads). See [Request limits](protocol.md#request-limits).

### Key management and configuration

- [`keymgmt/update`](../reference/api-reference/key-management/update-a-key.mdx#postKeymgmtUpdate): `label` is no longer required, and each field changes on its own. An absent field is kept, `descr: ""` removes the description, and a request with neither field gets 400. The `descr` prefix `EXTAID` is reserved (400 in `create`, `import`, `derive` and `update`). The system records (TLS key and certificate, EPA attestation key and certificate) are read-only (409).
- [`keymgmt/get`](../reference/api-reference/key-management/get-a-public-key.mdx#getKeymgmtGetKid) never returns private key material: for a stored private key DER (the TLS key, the EPA attestation key) it returns only the public key.
- X25519 public keys are checked (`keymgmt/import`, pairing, the `auth/init` keys, the configuration `userkey`): a u-coordinate of 0 or 1, of p - 1 or more, or with the top bit set gets 400 (in pairing, a value that makes the agreement fail already fails the `reply` signature check: 401). On NIST curves and secp256k1, `keymgmt/import` checks the whole public key.
- `mode` values may be up to 16 characters (1.2.2: 12).
- [`keymgmt/derive`](../reference/api-reference/key-management/derive-a-key.mdx#postKeymgmtDerive) uses HKDF-SHA512 with the info `encedo-derive:v1:<target type in lower case>` (1.2.2: HKDF-SHA256 with `encedo-<type>`), so a key derived by 1.2.x cannot be derived again with the same result. Sending both `ext_kid` and `pubkey` gets 400 (1.2.2 used `ext_kid`).
- **Device policy.** The `policy` array (`raw_ecdh_enabled`, `pubkey_in_search`, `pubkey_in_list`) is set once, in `cfg.policy` of [`POST /api/auth/init`](../reference/api-reference/authorization/initialisation.mdx#postAuthInit), and is read-only afterwards: `POST /api/system/config` with `policy` gets 400. An absent policy is off; a device upgraded from an older firmware has every policy off until it is initialised again.
- [`GET /api/system/config`](../reference/api-reference/system/configuration.mdx#getSystemConfig) no longer returns `devid` and now returns `policy`. On the PPA, `storage_mode` accepts only 80, 81, 83, 160, 161 or 163 (`cfg.storage_mode` of `auth/init`: other values get 400; `POST /api/system/config`: other values are not applied).
- [`POST /api/system/config`](../reference/api-reference/system/configuration.mdx#postSystemConfig) on a device that is not initialised still takes the bootstrap `tls` and, on the EPA, now also the attestation key bootstrap `att`. A user (`U`) token changing the passphrase must also prove the current one (since 1.3.1, see below).
- The TLS CSR (`gen_csr`) and the secure element CSR are PKCS#10 v1.

## New key types and modes

| Area | What is new |
|---|---|
| Key type `SHA1` | A 20-byte HMAC-SHA1 key for HOTP / TOTP seeds, made by `keymgmt/create` or `keymgmt/derive`, used by [`hmac/otp`](../reference/api-reference/cryptography-operations/otp.mdx#postCryptoHmacOtp). |
| Key mode `HPKE` | Marks a key for HPKE (NIST curves except secp256k1, X25519, X448, ML-KEM). See [Possible `mode` values](../reference/api-reference/key-management/create-a-key.mdx#possible-mode-values). |
| Key modes `ECDH_RAW`, `ECDH_RAW,ExDSA` | `ECDH` / `ECDH,ExDSA` plus the right to read the raw ECDH secret without the `raw_ecdh_enabled` policy (`create` and `derive` only; `import` refuses them). New in 1.3.1. |
| `keymgmt/create`, `derive` | `return_pubkey` adds the public key to the reply. `derive` accepts `hkdf_salt` and can derive from an HMAC key. |
| `keymgmt/search` | New filters `mode` and `type`. `return_pubkey` adds public keys when the policy `pubkey_in_search` is set. |
| `exdsa/sign` | `alg` `ECDSA` signs a digest made by the host (prehashed). `det: true` gives deterministic ECDSA (RFC 6979). |
| `pqc/mldsa/sign`, `verify` | `mode`: `ML-DSA` (pure, default), `HashML-DSA-SHA256/384/512`, `ML-DSA-mu` (external μ). Verification and ML-KEM encapsulation also work with imported public keys. |
| `cipher/encrypt`, `decrypt` | `CHACHA20-POLY1305`, and GCM / ChaCha20-Poly1305 `aad` of up to 256 B. |
| `crypto/ecdh` | `alg` `HKDF-SHA2-256/384/512` with `hkdf_salt`, `hkdf_ctx`, `hkdf_len`, and `hkdf_args` for up to 8 outputs from one agreement. |

The figures of the [crypto flows annex](../reference/crypto-flows/index.mdx) show how each mode derives its keys.

## Audit log format v2

The [audit log](../reference/api-reference/audit-log.mdx#log-file-format) changed from an HMAC chain to signed lines:

- Each file starts with `# <firmware name>`. Every other line is `<seq>|<ts>|<type>|<result>|<subject>|<data>|<sig>`, where `data` and `sig` are base64url and `seq` counts every line of the power-up from 0.
- Every line is Ed25519-signed with a **per-file signing key**. The header line (type 0, subject `v2`) carries that public key and its certificate: a signature by the device log key from [`GET /api/logger/key`](../reference/api-reference/audit-log.mdx#getLoggerKey). The per-file key changes at every power-up and at each UTC day change (`LOG_TYPE_LOGGER_KEY_ROTATE`, followed by a new header line). Each file can therefore be verified on its own; see [Verifying a log file](../reference/api-reference/audit-log.mdx#verifying-a-log-file).
- The log key is derived differently from 1.2.2, and since 1.3.1 its `nonce_signed` covers the label `encedo-logger-key:v1:` followed by the nonce. Use [`GET /api/logger/key/{nonce}`](../reference/api-reference/audit-log.mdx#getLoggerKeyNonce) for a proof of possession.
- New events include `LOG_TYPE_LOGGER_EVENTS_LOST` (events that could not be written), `LOG_TYPE_STORAGE_DEFRAG`, `LOG_TYPE_STORAGE_REPAIR`, `LOG_TYPE_STORAGE_UNLOCK` / `LOCK`, one per new key-based crypto operation (`crypto/random` is not logged), and (1.3.1) `LOG_TYPE_FAULT_RESET` and `LOG_TYPE_CONFIG_RESTORED`. The full list is under [Events and logs](general-information.md#events-and-logs).
- [`logger/list`](../reference/api-reference/audit-log.mdx#getLoggerList) supports a `limit`, returns statistics (`offset`, `listed`, `oldest`, `newest`, `current`) and no longer lists the file of the current session. `total` now counts only the downloadable log files (1.2.2: every directory entry). At power-up the PPA deletes the oldest files when there are 10,000 or more or less than 64 MB is free.
- On the EPA the log is not stored on the device: every line is published over MQTT.

## Other notable changes

- **Login context.** Issued tokens carry `org` (the request `Origin`), `upt` (uptime at login) and `v`. `ext/token` tokens also carry `actx`, the authenticator app context. [`POST /api/system/config/attestation`](../reference/api-reference/system/attestation.mdx#postSystemConfigAttestation) reports this context in its `auth` block.
- **Status and version.** [`GET /api/system/status`](../reference/api-reference/system/version-and-status.mdx#getSystemStatus) adds `cc_mode` and, only when something needs attention, `logger`, `defrag` and `keystore`. [`GET /api/system/version`](../reference/api-reference/system/version-and-status.mdx#getSystemVersion) adds the release CIDs `fwc` and `blc`. [`GET /api/system/selftest`](../reference/api-reference/system/self-test.mdx#getSystemSelftest) reports the result of each runtime self-test.
- **EPA attestation.** The EPA has its own attestation key, which comes from the bootstrap `att`, and answers the attestation endpoints like the PPA, with `device.assurance` `soft` (PPA: `hard`).
- **OpenAPI operation ids.** The operation ids in the OpenAPI file follow the method and path (for example `createKey` is now `postKeymgmtCreate`). Clients generated from the 1.2.2 file need new method names.

## Changes from 1.3.0 to 1.3.1

For integrators already on 1.3.0:

- **Key storage format (breaking):** see the warning at the top. A device upgraded from 1.3.0 must also be wiped and initialised again.
- **Key modes `ECDH_RAW` / `ECDH_RAW,ExDSA`** in `create`, `derive`, the `search` `mode` filter and the attestation; `mode` strings up to 16 characters. In `crypto/ecdh` the raw-secret check now runs after the agreement, so the agreement's own errors (4xx / 5xx) come before its 403.
- **`keymgmt/update`:** each field on its own (absent = kept, `descr: ""` removes it); `EXTAID` reserved as a `descr` prefix.
- **Tokens:** 5 minutes without `exp` (was 60 s), at most 12 h (was unlimited). The scope that an authenticator app approves for `ext/token` must pass the `auth/token` scope rules (406). A `jti` is consumed only after the issuer check.
- **Passphrase change with a user token:** [`POST /api/system/config`](../reference/api-reference/system/configuration.mdx#change-the-user-passphrase) needs a proof of the current passphrase as well. A proof that does not check out, or a `userkey` that is not a valid X25519 public key, gets 400 when nothing else changed (was 200 with the key unchanged). A master token works as before.
- **Cipher and wrap:** with a stored AES key, `alg` must equal the key size (a smaller `alg` used to take the first bytes of the key). The wrap KEK label now carries the KEK size, so material wrapped by 1.3.0 with an ECDH-derived KEK does not unwrap.
- **State checks:** `pqc/mldsa/verify` with a busy ML-DSA engine is 409 (was `verified: false`). `hpke/seal` to a raw `pubkey` refuses role `M` (403). `defrag/start` is 409 in a self-test failure state. `POST /api/system/config` works in a self-test failure state again. PPA: `storage/lock` works in that state too, and a self-test failure or a USB bus reset (re-plug, host change, wake-up) locks disk 1 and puts disk 0 back to its power-up mode. Every endpoint except `status` / `version` is 409 during an install or a disk format (`upgrade/check_fw` / `check_ui` only during a disk format).
- **Audit log:** failed TLS handshakes are counted into one `LOG_TYPE_TLS_ERROR` line. A check-in that moves the clock by more than 60 s writes `LOG_TYPE_RTC_SET`. `LOG_TYPE_KEY_DERIVE` data is the new KID followed by the parent KID. Key events end with the key storage counters. New: `LOG_TYPE_FAULT_RESET`, `LOG_TYPE_CONFIG_RESTORED`. `logger/key` signs the label followed by the nonce.
- **Damaged key storage** is tolerated at boot: keys outside the damaged ranges stay usable, `GET /api/system/status` shows `"keystore": "broken"`, and only [`defrag/start`](../reference/api-reference/system/storage-reclaim.mdx#getSystemDefragStart) removes the ranges (`defrag/check` reports `broken` / `broken_size`). A configuration save cut by a power loss is restored from a backup copy at boot.
- **Start-up:** the HTTP / HTTPS servers start only after the power-up self-test has finished, and a quick TRNG check runs first.
- **PPA TLS:** a TLS key and certificate imported with `POST /api/system/config` survive a wipe, so HTTPS starts after it. The check-in `newcrt` replaces the stored certificate again.
- **Reboots:** API reboots no longer leave the device in USB mode after a few quick restarts. Before the SD card is mapped, `status` shows `storage` as `0:-`.
- **Check-in and network:** `POST /api/system/checkin` sets the clock only from an `iat` between 2021-09 and 2100-01. DHCP gives each client (up to three) its own address. `hpke/seal` with DHKEM-X448 out of memory is 500 (was 406).
- **Hardening:**
  - The request parsing, the JWT and JSON limits and the deadlines listed under [HTTP layer](#http-layer) are new in 1.3.1.
  - A bearer token with an `ecdh` JWT header member gets 401.
  - A failed upload closes the connection.
  - A failed X25519 agreement in the auth and configuration flows is refused.
  - A refused `auth/init` leaves the configuration unchanged.
  - Firmware images and web UI archives get stricter format checks. A web UI archive must be signed by one of the pinned Encedo publishers, and an archive that does not unpack is 406 in `check_ui` / `install_ui`.
  - PPA: a locked or ejected disk reports no medium to the USB host.
  - The check-in trusts an updated list of backend keys.
