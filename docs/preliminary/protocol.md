---
title: "HTTP protocol details"
description: "The low-level HTTP mechanics every request to the Encedo HEM shares: transport, routing, limits, processing order, CORS, TLS, keep-alive, response format and encodings."
---

This page describes the HTTP layer of the Encedo HEM API as implemented by firmware 1.3.1: how the device is reached, how a request is parsed and routed, which limits apply, in which order the common checks run and what every reply looks like. The individual operations in the [API reference](../reference/api-reference/index.mdx) build on these rules and document only their own checks. The status codes themselves are explained in [General information](general-information.md#status-codes).

## Builds: PPA and EPA {/* #builds */}

The firmware is built in two variants. Operations or behaviour limited to one of them are marked in the API reference.

| Marker | Meaning |
|---|---|
| **PPA** | Encedo PPA (personal USB device): USB mass storage, SD card, static web UI, file uploads, `/api/storage/*`, `/api/logger/list` and `/api/logger/<id>`, `/api/system/config/provisioning`, firmware and web UI upgrade. |
| **EPA** | Encedo EPA (module with several HEM chips, one per slot 0..15): no mass storage, no static web UI, no file uploads. |
| **All** | Both builds. |

A route that exists only on the PPA answers **404** on the EPA.

## Transport {/* #transport */}

| Item | Value |
|---|---|
| Link | USB CDC-ECM virtual Ethernet adapter (both builds). The API is served on this virtual link. |
| Address | PPA factory default `192.168.7.1/24`, host name `my.ence.do`. EPA factory default `192.168.<100+slot>.1/24`, host name `_unknown_.cloud.ence.do` until the bootstrap / configuration sets one. After initialisation the device uses the host name chosen at initialisation. |
| DHCP | Both builds. The device hands out up to three addresses (device address + 1 .. + 3, PPA `192.168.7.2` .. `192.168.7.4`), one per client MAC address. The advertised lease time is 24 h, but a binding is kept until the device restarts: a release is ignored, so while three MAC addresses are bound a fourth host gets no offer. A renewal without the requested-address option gets no reply. DNS suffix `encedo`; the device is offered as DNS server only when its DNS server runs. |
| DNS | Only when the device setting `dnsd` is on (PPA default on, EPA default off; settable on the PPA only). Answers A queries for the configured host name and for the fixed name `my.encedo` with the device address (TTL 32 s). A query with authority or additional records, including an EDNS0 OPT record that many resolvers add, gets NOTIMP; a query for any other name or record type gets REFUSED. |
| HTTP | TCP port 80, 2 workers, connection buffer 2920 B for the request line, the headers and a small body. |
| HTTPS | TCP port 443, **TLS 1.3 only**, cipher suites `TLS_CHACHA20_POLY1305_SHA256` and `TLS_AES_256_GCM_SHA384`, 3 workers, connection buffer 11680 B. The listener starts only when a TLS certificate and key are available: on an initialised device the TLS key of the configured host name; on a PPA that is not initialised the TLS certificate and key stored on the device (since 1.3.1 kept by a wipe, so HTTPS comes back after it); on an EPA that is not initialised the TLS material of the bootstrap. |
| Start | Both listeners start only once the network is up **and** the power-up self-test, including the known-answer tests, has finished (passed or failed; since 1.3.1). Until then nothing listens on TCP 80 / 443. |
| TLS handshake failure | The connection is dropped without an HTTP reply. The handshake must finish within 15 s, and a client that pauses longer than 500 ms during the handshake is dropped too. Failed handshakes (except a socket error or a protocol-version mismatch) are counted and written to the audit log as a single `LOG_TYPE_TLS_ERROR` entry (data = the last error code, then the count) before the next other audit event, or about 60 s after the first counted failure (since 1.3.1; before, one entry per failure). The two handshake timeouts are not logged. |
| Same API on both ports | Both listeners serve the same API. Whether plain HTTP is accepted is decided per operation, see [TLS required (418)](#tls-required). |
| HTTP version | The request line must end in `HTTP/1.<digit>`; anything else is a malformed request line and the connection is dropped without a reply. The minor version is not checked. Replies are always `HTTP/1.1`. |
| Headers | At most 32 headers; header names are case-insensitive. |
| No-response cases | The connection is closed without any HTTP status for: a malformed request line or headers, more than 32 headers, a header block larger than the connection buffer, 2 s idle before or between requests, a request line and headers not complete within 15 s (always, since 1.3.1), and the DoS protection limit (below). |
| DoS protection | Device setting `http_option_dosprot_mode` (see [Configuration](../reference/api-reference/system/configuration.mdx#postSystemConfig)): 0 = off, 1..4 = the whole header block must arrive within 1..4 s, counted from the connection start (HTTPS: from the end of the TLS handshake) or from the end of the previous request, so it also limits the keep-alive idle time. **Factory default 2 s.** |
| Body read timeout | A body read gives up after 5 s without data, or when the whole body has not arrived within its deadline counted from the first body read: 15 s for a JSON body, 15 s + 1 s per 32 KB of `Content-Length` for a file upload (since 1.3.1). A JSON handler then runs on the truncated body and the connection is closed after the reply; an upload is answered **406** and closed. |
| Pipelining | Not supported. Bytes that arrive in the same read as the request headers but beyond the request (or beyond `Content-Length`) are discarded; bytes arriving in a later read are parsed as the next request on a kept-alive connection. Which case applies depends on network timing, so wait for each reply before sending the next request. |

## Methods

`GET`, `POST`, `DELETE` and `OPTIONS` (case-sensitive). Any other method gets **405**, without an `Allow` header, and the connection is closed. `OPTIONS` answers every path (CORS preflight, see [CORS](#cors)). `DELETE` exists only for [`/api/keymgmt/delete/<kid>`](../reference/api-reference/key-management/delete-a-key.mdx#deleteKeymgmtDeleteKid).

## Routing {/* #routing */}

- The raw request target is matched: there is no percent-decoding and no query-string stripping.
- A route is matched **exactly**, or, where the operation says so, **by prefix**: `/api/system/upgrade*`, `/api/keymgmt/list*`, `/api/keymgmt/get/*`, `/api/keymgmt/delete/*`, `/api/crypto/random*`, `/api/storage/unlock*`, `/api/logger/*`. `GET /api/system/config/attestation` and `GET /api/logger/key` match the exact path or the path followed by `/...`; `POST /api/system/config/attestation` is exact. The operation of a prefix route parses what follows and rejects an invalid suffix with 400 or 404.
- A query string on an exact route (e.g. `/api/system/status?x=1`) gets **404**. Exception (PPA): `/api/logger/key?...` and `/api/logger/list?...` fall into the `/api/logger/` prefix route, are taken as a log file id and get **400** (not 8 hex digits), after the 409 / 401 / 403 checks. On the EPA they get 404.
- An unknown `/api/` path, or a known path with a method it does not have (e.g. `GET /api/keymgmt/create`, `POST /api/system/status`), gets **404**. A PPA-only route on the EPA gets 404 (the `GET /api/system/upgrade/*` sub-paths only after the upgrade access check, so an initialised device answers 401 / 403 first; a non-JSON POST to an upload route gets 400, see [Request limits](#request-limits)).
- POST: the body is JSON when `Content-Type` starts with `application/json` (case-insensitive). Any other or a missing `Content-Type` makes the POST a file upload (PPA: upload routes only; EPA: always refused, see [Request limits](#request-limits)). A JSON POST to an upload route gets 404.
- Unknown JSON fields are ignored; a known field of the wrong JSON type is rejected with **400**.
- Non-`/api/` GET paths (PPA): static web UI files. `/app/...` is served from the disk root and every other path from the web UI directory; the query string is ignored; `<path>.gz` is served first, with `Content-Encoding: gzip`; a path or query string containing `/..` or `../` gets **406** (a name such as `a..b` is served); a missing file gets 404; `/` without an index page gets a 200 HTML redirect to `https://encedo.com/start`. On the EPA every non-`/api/` GET gets 404.
- A non-`/api/` DELETE or JSON POST gets 404. A non-JSON POST to any path first goes through the upload checks (413 / 400; EPA 400; PPA initialised device 401 / 403) and then gets 404.

## Request limits {/* #request-limits */}

| Limit | Value | Result |
|---|---|---|
| URI (path + query) | 1024 characters | longer: **414**, connection closed (checked before the method) |
| Headers | 32 headers; header block at most 2920 B (HTTP) / 11680 B (HTTPS) | connection dropped, no reply |
| `Authorization` | at most 2048 characters after `Bearer ` | longer: **401** before the token is decoded |
| Header lines | no folded (obs-fold continuation) header line | **400**, connection closed, any method including OPTIONS (since 1.3.1); see [Processing order](#processing-order) for how it interacts with `Transfer-Encoding` |
| `Origin` | at most 256 characters | longer (or not storable because the device is out of memory): **400**, connection closed, any method including OPTIONS (since 1.3.1; a CORS allow-list entry is at most 127 characters, so a longer `Origin` could never match) |
| JSON body | 7300 B | larger: **413**, connection closed |
| JSON structure | at most 128 structural tokens (`{` `[` `,` `:` outside strings) in a JSON body; the largest valid request has about 70 | more: **400** (since 1.3.1), checked after the body is read and before routing, so also on an unknown path |
| JSON nesting | 8 levels of objects / arrays | deeper: **400** (the JSON does not parse). The limit applies to every JSON the device parses, also the header and claims of a JWT (since 1.3.1; the deepest documented request has 3 levels) |
| Upload (non-JSON POST) | `Content-Disposition` with `filename=` (quoted or not) and `Content-Length` at most 16 MiB | no file name or larger than 16 MiB: **413**; name not 1..24 characters of `[A-Za-z0-9._-]` or starting with `.`: **400** (both close the connection). These checks run in **both builds**; after them the EPA answers **400**, so an EPA upload without a file name gets 413 |
| [`upload_fw`](../reference/api-reference/system/upgrade/firmware/index.mdx#postSystemUpgradeUploadFw) (PPA) | file name exactly `firmware.bin` or `firmware.hex` (case-insensitive), smaller than 3 MiB | checked in this order: install, disk format or firmware check running: **409**; 3 MiB or larger: **413** (also with a wrong name); any other name: **400** |
| [`upload_ui`](../reference/api-reference/system/upgrade/management-app.mdx#postSystemUpgradeUploadUi) (PPA) | file name exactly `webroot.tar` (case-insensitive) | install or disk format running: **409** first; any other name: **400** |
| `X-Request-ID` | 1..64 characters of `[A-Za-z0-9._-]` | echoed in the reply; an invalid value is ignored (not echoed), see [X-Request-ID](#x-request-id) |

## Content-Length and Transfer-Encoding

| Condition | Code |
|---|---|
| `Transfer-Encoding` header present (any value, any method including OPTIONS) | **501**, connection closed. Chunked bodies are not supported. Exception: when a folded header line or an `Origin` over 256 characters comes before the `Transfer-Encoding` line, that line is not seen and the reply is the **400** for the bad line |
| POST: `Content-Length` not a plain decimal number, larger than 2147483647, or repeated with a different value | **400**, connection closed |
| POST: `Content-Length: 0` | **400**, connection closed |
| POST: `Content-Length` missing | **411** |
| Body shorter than `Content-Length` (peer closed, 5 s idle or the body deadline passed, see [Transport](#transport)) | the operation runs on the truncated body (usually 400) and the connection is closed after the reply; an upload gets **406**, connection closed |

GET, DELETE and OPTIONS ignore `Content-Length` and `Content-Type`. A body sent with them is not skipped: bytes that came in the same read as the headers are discarded, bytes arriving later are parsed as the next request on a kept-alive connection (normally that fails and the connection is dropped without a reply). Do not send a body with these methods.

`Expect: 100-continue` is honoured: `HTTP/1.1 100 Continue` is sent after the token and size checks (JSON body) or after the file name, scope and busy checks (uploads).

## Processing order {/* #processing-order */}

The checks below run before the operation itself, so their status codes can be returned by every operation. The operation's own checks follow at "handler".

- **Any method:** 414 (URI too long) first; then a method other than GET / POST / DELETE / OPTIONS gets 405. Both are sent before the headers are parsed, so neither carries CORS headers or the `X-Request-ID` echo.
- **GET / DELETE:** 414 → 501 (`Transfer-Encoding`) → 400 (folded header line or `Origin` over 256 characters) → 412 (CORS, only with `Origin`) → 503 (remote soft brick, every path except `/api/system/checkin`) → 401 (only when `Authorization` is sent and invalid) → route (404) → handler.
- **POST, JSON body:** 414 → 501 → 400 (header line / `Origin`) → 412 → 503 → 400 / 411 (`Content-Length`) → 401 (token sent and invalid) → 413 (body larger than 7300 B) → `100 Continue` → body read → 400 (more than 128 JSON structural tokens) → route (404) → handler. A 500 can occur in between when the device runs out of memory.
- **POST, file upload:** 414 → 501 → 400 (header line / `Origin`) → 412 → 503 → 400 / 411 (`Content-Length`) → 401 (token sent and invalid) → 413 / 400 (file name, size) → EPA: 400; PPA initialised device: 401 (no token) → 403 (scope `system:upgrade` or, since 1.3.1, `system:config`) → route (404) → handler.
- **OPTIONS:** 414 → 501 → 400 (header line / `Origin`) → 412 → 204.
- **`Transfer-Encoding` together with a folded header line or an over-long `Origin`:** the header pass stops at the bad line. A `Transfer-Encoding` line before it gives the 501 (without the `Origin` echo); one after it is not seen and the reply is the 400.
- **Typical handler order:** 409 (device state) → 401 (token missing) → 418 (TLS required) → 400 (request body) → 403 (scope / role). Many operations deviate (for example the `/api/auth/*` operations check the RTC (403) before 409, the `/api/keymgmt/*` operations check the scope before the body, `keymgmt/search` validates the body before the token); each operation documents its own order.

:::note Changed in 1.3.1
While a software install runs or (PPA) the disks are being formatted, every `/api/` endpoint except [`GET /api/system/status` and `GET /api/system/version`](../reference/api-reference/system/version-and-status.mdx) answers **409**. Exception: `GET /api/system/upgrade/*` checks only the disk format for every sub-path; during an install only `install_fw`, `install_ui` and `usbmode` are 409, while `check_fw` and `check_ui` still report their check state. Each operation places this check in its own order. OPTIONS and static files have no busy check.
:::

## CORS {/* #cors */}

The CORS check runs only when the request has an `Origin` header, for every method (also OPTIONS and static files).

- The part of `Origin` after `scheme://` (`host[:port]`; the scheme is ignored) is compared case-insensitively with the space-separated allow-list in the device setting `origin` (see [Configuration](../reference/api-reference/system/configuration.mdx#postSystemConfig); factory default `*`, at most 127 characters).
- Allow-list entries:

  | Entry | Matches |
  |---|---|
  | `*` | any origin |
  | `*.domain` | exactly one non-empty extra label (without a dot) before `.domain`. The origin's `host[:port]` must end with `.domain` as written, so an origin with a port matches only an entry that carries the same port (`*.example.com:8443`) |
  | anything else | exactly this `host[:port]` |

- No match, an `Origin` without `://` (e.g. `null`) or an empty allow-list: **412**, connection closed. The refused origin is not echoed: the 412 carries no `Access-Control-Allow-Origin` and no `Vary` (since 1.3.1).
- An `Origin` longer than 256 characters is refused before the CORS check with **400**, connection closed, no origin echoed (since 1.3.1). The same holds for the 400 for a folded header line.
- When `Origin` was sent and accepted, API replies carry `Access-Control-Allow-Origin: <origin as sent>` and `Vary: Origin`. Exception: the 501 (`Transfer-Encoding`) is sent before the CORS check and echoes the `Origin` in the same way, allowed or not (but not when the same request also has a folded header line or an over-long `Origin`).
- There is no `Access-Control-Allow-Credentials` and no `Access-Control-Expose-Headers`.
- `OPTIONS` (any path) gets **204** with `Content-Length: 0` and:

  | Header | Value |
  |---|---|
  | `Access-Control-Allow-Methods` | `GET, POST, DELETE, OPTIONS` |
  | `Access-Control-Allow-Headers` | `Content-Type, Authorization, X-Request-ID` (PPA adds `Content-Disposition`) |
  | `Access-Control-Max-Age` | `86400` |
  | `Vary` | `Origin` |
  | `X-Content-Type-Options` | `nosniff` |
  | `X-Request-ID` | echo of a valid request value |
  | `Access-Control-Allow-Private-Network` | `true` - PPA only, when the request has `Access-Control-Request-Private-Network: true` |
  | `Private-Network-Access-Name` | `encedo-ppa` - PPA only, same condition |

  A preflight is never checked for a token and never gets 503.

## TLS required (418) {/* #tls-required */}

The following operations refuse a request that came over plain HTTP (port 80) with **418**:

- every `/api/keymgmt/*` endpoint;
- every `/api/crypto/*` endpoint;
- [`POST /api/system/config/attestation`](../reference/api-reference/system/attestation.mdx#postSystemConfigAttestation) whenever `kid` is sent (key attestation, with or without `pop_args`).

All other endpoints also work over HTTP, so a device whose TLS certificate is missing or expired can still be checked in, configured or wiped over port 80. The 418 status line has an empty reason phrase (`HTTP/1.1 418 `).

## Keep-alive and connection close {/* #keep-alive */}

The connection stays open after a reply only when **all** of these hold:

- the request had `Connection: keep-alive` (a token in the header's list; HTTP/1.1 default persistence is not assumed);
- the whole request body was read;
- the status is 2xx or one of 400, 404, 406, 409, 418;
- the reply is not one that always closes: 501, the 400 for a bad `Content-Length`, the 400 for a folded header line or an over-long `Origin`, 413, upload errors, 503, the 202 of `defrag/start`, and the 200 of `install_fw`, `usbmode`, `reboot`, `shutdown` and of `POST /api/system/config` with `wipeout` (the device restarts or changes mode).

As a result, **401, 403, 405, 411, 412, 413, 414 and all 5xx always close the connection**. 405 and 414 are sent before the headers are parsed, so `Connection: keep-alive` is never seen for them.

"Whole body read" is tracked only for JSON POST bodies (GET, DELETE and OPTIONS count as read). Every reply sent before a POST body was read (the 400 / 411 / 401 of the common checks, `Content-Length: 0`) therefore closes, and every reply to a file upload, also a 200, carries `Connection: close`. A failed upload closes the connection (406 when the body did not all arrive, 500 on a write error; since 1.3.1).

After the 200 of `upload_fw` / `upload_ui` the device does not drop the socket itself: it keeps reading it as for a next request until the client closes it, a timeout runs out or the following bytes do not parse as a request, so close the connection from the client side.

The reply's `Connection` header says `keep-alive` or `close`. Streamed replies (static files, the log download) always advertise `keep-alive`; static files close anyway when the client did not ask for keep-alive, and the log download always closes.

## Response format

| Item | Value |
|---|---|
| Status line | `HTTP/1.1 <code> <reason>` (418: empty reason phrase) |
| Success body | A JSON object, or no body. `Content-Type: application/json; charset=utf-8` on every API reply (also on 204 and on errors). Exceptions: [`GET /api/logger/<id>`](../reference/api-reference/audit-log.mdx#getLoggerFile) streams the log file as `text/plain`; static files have the MIME type of their extension. |
| Error body | **Empty** (`Content-Length: 0`): the status code is the only error information. Exceptions: some 500 replies of the attestation operations carry a short tag as the body (`atecc_1` .. `atecc_5` for GET on the PPA, `atecc_6` for POST; labelled `application/json` but not valid JSON); the 409 of `GET /api/system/defrag/start` carries the JSON reclaim report; the 400 / 406 / 409 of `POST /api/system/config` carry its JSON reply (`"updated": false`). |
| Always | `Content-Length`, `Content-Type`, `Connection`, `Cache-Control: no-store, no-cache`, `X-Content-Type-Options: nosniff` |
| Never | `Server`, `X-Powered-By` or any other software / version banner |
| Over TLS | `Strict-Transport-Security: max-age=15552000` when HSTS is enabled (device setting `http_option_hsts`; **factory default off**) |
| Conditional | `X-Request-ID` (echo of a valid request value); `Access-Control-Allow-Origin` and `Vary: Origin` (when `Origin` was sent and passed the CORS check, and on the 501; not on the 412 or on the 400 for an over-long `Origin`); `WWW-Authenticate: Bearer realm="hem"` (on 401). None of the request-dependent headers are on 414 / 405, which are sent before the headers are parsed. |
| Static files, log download, OPTIONS 204 | No HSTS. Static files and the log download also carry no `X-Request-ID` and no `Vary`; static files no CORS header. For static files this applies to the streamed file (200) only: a static 404 / 406 / 500 and the `/` redirect page are built like API replies and carry the headers above. |

The meaning of each status code is listed in [General information](general-information.md#status-codes); token handling (401, `WWW-Authenticate`) is described under [Bearer token (JWT)](general-information.md#bearer-token-jwt).

## X-Request-ID {/* #x-request-id */}

A client may send `X-Request-ID` with 1..64 characters of `[A-Za-z0-9._-]` to correlate requests and replies. A valid value is echoed unchanged in the reply (also on errors and on the OPTIONS 204); an invalid value is ignored and not echoed. It is not echoed on 414 / 405, which are sent before the headers are parsed, nor on static files and the log download. When a request is refused with 400 for a folded header line or an over-long `Origin`, a valid `X-Request-ID` that came before the offending line is still echoed.

## Encoding {/* #encoding */}

- **base64.** Binary values are classic base64 (RFC 4648 section 4) with padding. Input is **strict**: standard alphabet only (`-` and `_` are rejected), length a multiple of 4, `=` padding only at the end, canonical (the unused bits of the last character must be zero, so `Zh==` is rejected), no whitespace. Otherwise the request gets **400**; inside the signed request JWTs of the authorisation operations the error code can differ (e.g. 401 or 406), see each operation. The device emits padded standard base64 without line breaks in its JSON replies.
- **Certificates from the Encedo backend** are the exception: the check-in `newcrt` ([`POST /api/system/checkin`](../reference/api-reference/system/checkin.mdx#postSystemCheckin)) and the PPA provisioning `crt` ([`POST /api/system/config/provisioning`](../reference/api-reference/system/configuration.mdx#postSystemConfigProvisioning)) accept CR, LF, space and tab anywhere in the value. The EPA bootstrap certificate (`att.crt` of [`POST /api/system/config`](../reference/api-reference/system/configuration.mdx#postSystemConfig)) is strict like every other field.
- **base64url** (no padding) is used only inside JWT segments, for the optional nonce path segments (`/api/system/config/attestation/<nonce>`, `/api/logger/key/<nonce>`) and in the `data` / `sig` fields of the audit log lines.
- **KIDs** are 16 bytes written as exactly 32 hex characters (input: either case; output: lowercase).
- **Timestamps** are unix epoch seconds.
- **Reserved HKDF prefix:** a caller-supplied HKDF context (`hkdf_ctx` of the cipher, wrap and ECDH operations, `info` of [`POST /api/crypto/kdf`](../reference/api-reference/cryptography-operations/kdf.mdx#postCryptoKdf)) whose decoded value starts with `encedo-` gets **400**.
