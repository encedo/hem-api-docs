---
title: "General information"
description: "Operational security, how to read the API reference, access to the device, users, roles and scopes, the access matrix, bearer tokens, the init structure, the audit log events and the status codes of firmware 1.3.1."
---

This page describes what applies to the whole API of firmware 1.3.1: who can call what, how tokens work, which
events the audit log records and what each status code means. The low-level HTTP mechanics (transport, routing,
request limits, processing order, CORS, keep-alive, encodings) are described in
[HTTP protocol details](protocol.md); the changes since 1.2.2 are listed in [What's new](whats-new.md).

## Operational security basics

Here are a few steps the developer should follow to achieve proper operational security of the Encedo HEM:

* First and foremost, DO NOT leave your Encedo HEM device unattended. We did our best to secure the device, but the other side may have a multi-million-dollar budget to break in. Do not make their lives easy:
  * make the Encedo PPA a personal device, attach it to your keychain or similar;
  * install the Encedo EPA in a professional data centre or server room with controlled and limited physical access.
* Always check the security of the TLS connection; do not ignore warnings or any other issues with TLS session security. This is critical to the confidentiality of your data (e.g. during encryption/decryption) and of the JWT tokens. The consequences of leaked tokens can be tragic!
* If your application uses passphrase-based user authentication (user password), keep the runtime environment secure. Do not store passwords in the code (hardcoding)! For web apps, remember that some browser plugins can record keystrokes or steal your password. Use the free Encedo Mobile Authenticator instead of passwords if possible.
* Request tokens with the narrowest scope and the shortest lifetime your application needs (see [Bearer token](#bearer-token-jwt)), and keep the CORS allow-list (configuration field `origin`, factory default `*`) limited to the origins of your applications (see [CORS](protocol.md#cors)).
* HSTS is **off** by factory default; enable it in the [configuration](../reference/api-reference/system/configuration.mdx#postSystemConfig) (`http_option_hsts`) once HTTPS works for all your clients.
* Check the logs from time to time :) The logging of every security-related activity by the Encedo HEM is a very powerful feature. Consider integrating the Encedo HEM logs deeply with a SIEM or other automated security monitoring tools (see [Events and logs](#events-and-logs)).
* Temperature operating range: 0 - 40 °C
* Humidity: 10 - 90 %
* Electrical operating range:
  * Encedo PPA: USB 2.0 HighSpeed compliant, 4.75 V - 5.25 V, 100 mA
  * Encedo EPA: 230 V / 3 A

## How to read API references?

Encedo HEM implements a classic CRUD (create-read-update-delete) type of API, a RESTful HTTP(S) based API. The API
is stateless: every request carries its own credentials (a bearer token or a signed request JWT).

The API is served over both HTTP (port 80) and HTTPS (port 443, TLS 1.3 only). Most operations work over both; all
[key management](../reference/api-reference/key-management/index.mdx) and
[cryptography](../reference/api-reference/cryptography-operations/index.mdx) operations, and the key attestation
(`POST /api/system/config/attestation` with `kid`), require HTTPS and answer **418** over plain HTTP (see
[TLS required](protocol.md#tls-required)). The login, the initialisation, the check-in and the configuration work
over plain HTTP too, so that a device without a valid TLS certificate can still be repaired.

Request parameters sent in the body are a JSON object, sent with the header `Content-Type: application/json`. A POST
without that content type is treated as a file upload (see [Routing](protocol.md#routing)) and fails on every
other route. Replies are JSON objects (`Content-Type: application/json; charset=utf-8`); error replies have an
**empty body**, so the status code is the only error information (exceptions are listed under
[Status codes](#status-codes)). Binary values are standard base64 with padding, key IDs (KIDs) are 32 hex
characters, timestamps are unix seconds (see [Encodings](protocol.md#encoding)).

On factory-default (so-called "fresh", not initialised) PPA devices, the firmware and the management application
can be upgraded over the HTTP interface without a token. This is possible because the uploaded file is digitally
signed, and its integrity and signature are validated before installation.

All API reference endpoints refer to the domain `my.ence.do`. This is the default domain of the Encedo PPA and is
used here as a reference. After personalisation, the device may be available under a custom domain chosen by the
user.

Each operation in the [API reference](../reference/api-reference/index.mdx) has the same structure:

* The **Roles** and **Scope** badges say which user roles may call it and which token scope it needs (see
  [Users, roles and access scope](#users-roles-and-access-scope)).
* **Headers**, **Path Parameters** and **Request Body** tables; a red asterisk marks a required item.
* **Response status code**: one tab per status code the operation itself returns, with the example reply or the
  causes. The codes the request dispatcher can return for any request (411, 412, 413, 414, 501, 503) are listed
  in one line under the tabs (see [Status codes](#status-codes)).
* **Log entries**: the audit-log events the operation writes (see [Events and logs](#events-and-logs)).
* **Crypto flows**: for cryptographic and key-management operations, links to the figures of the
  [Annex: crypto flows](../reference/crypto-flows/index.mdx), which show what happens inside the device.

Some operations exist only in the **PPA** build (the USB device with mass storage), not on the **EPA** (the
appliance module). Such operations are marked; on the EPA their path answers 404 (see [Builds](protocol.md#builds)).

## Access to the device

Depending on the version (Encedo PPA or EPA), access to the device differs slightly. In both cases it is the same
web API (the EPA lacks the storage, audit-log list and download, provisioning and firmware / management-app upload, check
and install endpoints, as noted in the API reference), but the address is different. The device appears to the host as a USB network adapter
(CDC-ECM) and serves the API on that virtual link; its DHCP server gives addresses to up to three clients.

The Encedo PPA in the factory default state (fresh, just delivered or after a wipe-out) serves the API at
`192.168.7.1`, under the domain `my.ence.do`, which its own DNS server resolves (the DNS server runs when the
`dnsd` option is on, the PPA default; it also answers the fixed name `my.encedo`). The TLS certificate is issued
for the configured host name, so use that name for HTTPS.

The Encedo EPA (delivered for on-premises installations) in the factory default state serves each HEM chip at
`192.168.<100 + slot>.1` (slot 0..15 in the module) and is available under the technical domain presented in the
Delivery Note. Assume the Delivery Note states in section _Setup Details_ that the technical domain is
`*.e400123-a1.cloud.ence.do` for node A1: the Encedo HEM chips are then accessible under the domains
`c1.e400123-a1.cloud.ence.do`, `c2.e400123-a1.cloud.ence.do` and so on, one per chip. For node B2, it will be, e.g.
`c1.e400123-b2.cloud.ence.do`.

The Encedo EPA subscribed to in a SaaS model (where users get access to just one HEM chip) presents its
configuration (and domain) in the email sent to the buyer as a summary of the subscription.

After the device is initialised, it is available under the domain selected by the user during the
[initialisation](../reference/api-reference/authorization/initialisation.mdx) procedure.

HTTPS is available only once the device has a TLS key and certificate: on an initialised device the one stored for
its host name, on a fresh device the one supplied with the bootstrap of
[`POST /api/system/config`](../reference/api-reference/system/configuration.mdx#postSystemConfig). Until then only
plain HTTP answers; [`GET /api/system/status`](../reference/api-reference/system/version-and-status.mdx#getSystemStatus)
over HTTP reports `"https": false`.

## Troubleshooting

If you encounter any issues using the API, please review the API reference carefully. The response code may say a
lot :) Remember that error replies have no body: the [status code](#status-codes) and the causes listed for it on
the operation's page are the diagnosis.

The first stop should be the endpoint
[Get device status](../reference/api-reference/system/version-and-status.mdx#getSystemStatus). It needs no token and
works in almost every state. Check:

* `ts` / `time`: present only when the real-time clock (RTC) is set. The clock is needed by the initialisation, the
  external-authenticator login and, with the `trusted_ts` policy, the local login; set it with a
  [check-in](#what-is-a-check-in-procedure).
* `fls_state`: any non-zero value means the Encedo HEM is in a failure (FLS) state and most operations answer
  409. Check the reason in the [FLS state bits](../reference/api-reference/system/version-and-status.mdx#fls-state-bits).
  The state lasts until the next power-up.
* `inited: false`: the device is not initialised yet; only the operations marked "init." or "none" in the
  [access matrix](#access-matrix), the bootstrap and the initialisation itself work.
* `https: false` (over plain HTTP): the HTTPS server is not running (no TLS key and certificate, or they failed to
  load).
* `keystore: "broken"`, `defrag: "service"` or `logger`: problems of the key storage or the audit log, described
  with the [status reply](../reference/api-reference/system/version-and-status.mdx#getSystemStatus).

While a software install runs or (PPA) the disks are formatted after the initialisation, every `/api/` endpoint
except `status` and `version` answers 409; poll `status` until it is done.

The second stop should verify that the TLS server is functioning correctly. The certificate may expire if the
device is not used for an extended period. The renewal is automatic: perform a complete
[check-in](#what-is-a-check-in-procedure) (the backend sends the new certificate) and
[reboot](../reference/api-reference/system/reboot.mdx#getSystemReboot) the HEM (both work over plain HTTP); the
renewed certificate is used after the reboot.

:::warning Upgrading to 1.3.1
Firmware 1.3.1 changed the key storage format: a key storage written by an earlier firmware cannot be read after
the upgrade, the TLS key and certificate included (so there is no HTTPS). Wipe the device
([`POST /api/system/config`](../reference/api-reference/system/configuration.mdx#postSystemConfig) with `wipeout`,
which works over plain HTTP and in a failure state) and initialise it again. See [What's new](whats-new.md).
:::

Encedo PPA users can use the online wizard available at [https://encedo.com/rescue/](https://encedo.com/rescue/)
and follow the instructions.

## What is a check-in procedure?

The check-in is a simple challenge-response protocol between the Device (issuer of the challenge message) and the
Encedo Backend (issuer of the response message), run by the client application, which passes the messages along.
The idea for this process is as follows:

* The device needs a trusted source of the real-time clock (RTC).
* The device holds a built-in list of trusted backend public keys, allowing it to validate the response (integrity
  and origin).
* The backend can send information about the availability of a new firmware version.
* An update of the TLS certificate can be sent transparently.
* It is possible to implement remote management (lock, wipe, soft brick).
* The process was designed with privacy in mind.

For daily usage, the primary purpose of this procedure is to set the real-time clock (RTC) inside the device. The
time is unknown after every power-up (or reboot) of the device, but it is critical for authentication. Therefore
the application should check whether the RTC is set (`ts` in
[`GET /api/system/status`](../reference/api-reference/system/version-and-status.mdx#getSystemStatus)); while it is
not, the initialisation (`GET` / `POST /api/auth/init`) and the external-authenticator login
(`ext/request`, `ext/token`) answer 403, and so does the local login (`/api/auth/token`) when the `trusted_ts`
policy is on. With `trusted_ts` off, a successful local login can set the clock from its `iat` instead.

The procedure has two steps:

1. [`GET /api/system/checkin`](../reference/api-reference/system/checkin.mdx#getSystemCheckin) returns the
   challenge JWT `check`. The application forwards it to the Encedo backend.
2. The backend answers with a signed reply JWT, which the application posts as `checked` to
   [`POST /api/system/checkin`](../reference/api-reference/system/checkin.mdx#postSystemCheckin). The device accepts
   it only when it is signed by one of its trusted backend keys and carries the `jti` of a challenge issued less
   than 120 s ago (each reply is accepted once). It then runs the remote action the reply carries (only when the
   `trusted_backend` policy is on), replaces the TLS certificate when the reply has `newcrt`, answers, and finally
   sets the RTC from `iat` (only a plausible time: 1631050000 &lt; `iat` &lt; 4102444800, i.e. between 2021-09 and
   2100-01; otherwise the clock is left unchanged).

Both JWTs are HS256 with the extra header member `"ecdh": "x25519"`: the HMAC key is the X25519 agreement between
the device's per-power-up session key and the other party's public key, so only the backend holding the matching
private key can verify the challenge and produce a valid reply. Neither step needs a bearer token, and both work
over plain HTTP, also on a device that is not initialised, in a failure state or remotely soft-bricked (but not
while a software install or a disk format is running: 409).

Example `check` challenge (decoded):

```json
// header
{
  "alg": "HS256",
  "ecdh": "x25519",
  "typ": "JWT"
}
// payload
{
  "jti": "kIA3YrCAbi1vCU1h8ypn2Kts1QSDOQUKNsaUIgWoSr0=",
  "iss": "0kRmCliUQvRwfxi7T1ek2GtbSERzMFRGLeyO1r1tEXo=",
  "qid": "e6PAvCZrmMc0fUT0KzmL7I3TIz6QFA4JBjYslE9f+/A=",
  "aud": "un9NTSLCRnLDkS/ixTG5HICVH9wzPncpLnCKk9/ZsHc=",
  "fws": "XgMKbax7cifkMWC8ZFypcBghcj/akwbI6E3CCMieAnoUjWdrvw4IO4RHfqfisvxGfBbFyHJniTVRorjfw7cWtg==",
  "bls": "7c5ee794usph3MBmjgiyW4hFzxC3A8NCv4SQrmmhyHxuJA9RI9TZZnzEZjWwiFkxr2b2lX/gIRmMcmjp8Qa4Dg==",
  "uis": "2W/AbJwPedopPVrMvEXjxvAgZ2+goyuAly0mQF9ymDs=",
  "csn": "KfsaKKvNl4LvPigl0GmGBg=="
}
// signature
<base64url HMAC-SHA256>
```

| Claim | Meaning |
|---|---|
| `jti` | Device nonce (32 B), valid for 120 s, accepted once as the `jti` of the reply |
| `iss` | The device's session X25519 public key, new at every power-up |
| `qid` | Per-power-up device identifier (32 B), see [Privacy notes](#privacy-notes) |
| `aud` | The firmware's X25519 public key (`fwk` of [`GET /api/system/version`](../reference/api-reference/system/version-and-status.mdx#getSystemVersion)) |
| `fws` | Firmware signature (64 B) |
| `bls` | Bootloader signature (64 B); only when the bootloader and the firmware have the same publisher |
| `uis` | PPA only: hash of the installed management web app (32 B) |
| `csn` | Serial number of the TLS certificate; only when a certificate is loaded and the host name is a `<name>.ence.do` name |

Example `checked` reply from the backend (decoded):

```json
// header
{
  "alg": "HS256",
  "ecdh": "x25519",
  "typ": "JWT"
}
// payload
{
  "jti": "kIA3YrCAbi1vCU1h8ypn2Kts1QSDOQUKNsaUIgWoSr0=",
  "iat": 1792922400,
  "iss": "HZgDdk8pYjtLQCunwz/KTnwpFA3ELGlkIjKbxMyrEwI=",
  "status": "VKn3hqKX2WR37rsvGnNYKs3FscMxw9uqVF/JhtHUen0="
}
// signature
<base64url HMAC-SHA256>
```

`iss` is the backend key (one of the four keys trusted by firmware 1.3.1), `status` encodes the remote action
(none, or lock `L`, wipe `W`, report `R`, soft brick `B`, force upgrade `U`), `iat` sets the clock, and the optional
`newcrt` carries a renewed TLS certificate. The device replies with the decoded action, e.g.
`{"status": "OK"}`. The details are in [Check-in](../reference/api-reference/system/checkin.mdx#postSystemCheckin).

## Privacy notes

The check-in process was designed with privacy in mind. The challenge carries no permanent device identifier: the
session key (`iss`) is new at every power-up, and `qid` is an HMAC of that session key keyed with the device's
instance identifier, so it changes at every power-up too. For a backend that does not know the instance identifier,
every transaction (`check` -> `checked`) is anonymous and cannot be linked to earlier ones. The other claims
describe the installed software (`fws`, `bls`, `uis`) and, for devices with an Encedo `*.ence.do` host name, the
TLS certificate to be renewed (`csn`).

The mechanism can offer enterprise-level remote management of the devices deployed in an organisation. Remote
management is based on uploading the `instanceid` value, which uniquely identifies every instance of Encedo HEM, to
the backend: with it, the backend can recognise the device's `qid`. The `instanceid` is generated as a result of
[personalisation](../reference/api-reference/authorization/initialisation.mdx#postAuthInit) and is also reported
by [`GET /api/system/config`](../reference/api-reference/system/configuration.mdx#getSystemConfig).

## Users, roles and access scope

There are three user roles, each with different access rights and limitations. The role is the `sub` claim of the
bearer token:

<Tabs>
<TabItem value="user" label="User">

**Local User** (`sub` = `U`): a regular user authenticated with a passphrase-derived key (the `userkey` of the
configuration), for general usage. Uses keys, manages keys, pairs external authenticators and changes the
configuration. The user account is refused at login after a remote lock (check-in action `L`) until the next
power-up.

</TabItem>
<TabItem value="master" label="Master">

**Administrator** (`sub` = `M`): the master user (the `masterkey` of the configuration), intended for rescue
purposes. It can change the configuration (also wipe the device), read the audit log, reboot and upgrade, but it is
refused (403) by every key management, cryptography (except random bytes) and storage operation, and it cannot
pair external authenticators. The master login still works after a remote lock.

</TabItem>
<TabItem value="extauth" label="ExtAuth">

**Remote User** (`sub` = base64 of the KID of the paired app key): a user authenticated by an external
authenticator (e.g. the Encedo Mobile Authenticator available on Google Play and the Apple App Store) through
[external authentication](../reference/api-reference/authorization/external-authenticator/authentication.mdx). The
scope is approved in the app. It can use keys like the local user, but it cannot change the configuration or pair
further authenticators.

</TabItem>
</Tabs>

Local User and Administrator tokens are issued by
[`POST /api/auth/token`](../reference/api-reference/authorization/user-authentication.mdx#postAuthToken): the key that
signed the login request decides the role. The [initialisation](../reference/api-reference/authorization/initialisation.mdx#postAuthInit)
returns a first token with scope `system:config` and role `U`.

Every token carries a **scope**: a string, or an array of 1 to 8 strings, requested at login. Each operation
requires one of the scope values listed below and checks it in the handler; a missing or wrong scope gives **403**,
normally audit-logged as `LOG_TYPE_FAILED_SCOPE_CHECK`. The scope is matched **exactly** (case-sensitive, no prefix
match): `keymgmt:list` does not grant `keymgmt:list:x`, and `system:config` does not imply `keymgmt:gen`. For an
array, the values are checked in order and the first match grants access. The one exception is storage, where the
disk number and the `:ro` / `:rw` suffix are read from the `storage:disk…` value.

Requested scopes are validated at login (400 for anything invalid): only the values in the table below, at most 8
values, each at most 44 characters, no duplicates, at most one `storage:*` value.

| Scope | Grants (where several scopes are named for an operation, any one of them is enough) |
|---|---|
| `auth:ext:pair` | Pairing an external authenticator (`ext/init`, `ext/validate`, `ext/mac`); `GET /api/system/config`; `keymgmt/search` |
| `system:config` | `GET` / `POST /api/system/config`, self-test, storage reclaim (`defrag/*`), pairing, the upgrade operations and uploads, reboot, shutdown |
| `system:upgrade` | The upgrade operations and uploads, reboot |
| `system:shutdown` | Shutdown, reboot |
| `logger:get` | Audit log key, list and download; `GET /api/system/config` |
| `logger:del` | Accepted in a token; no operation uses it (audit logs cannot be deleted through the API) |
| `keymgmt:list` | Listing keys; `keymgmt/search` |
| `keymgmt:search` | `keymgmt/search` |
| `keymgmt:get` | Reading a public key (`keymgmt/get`) |
| `keymgmt:del` | Deleting a key |
| `keymgmt:gen` | Creating a key; also `keymgmt/get` and `keymgmt/derive` |
| `keymgmt:upd` | Updating a key's label or description |
| `keymgmt:imp` | Importing a key |
| `keymgmt:derive` | Deriving a key |
| `keymgmt:use:<kid>` | Cryptographic operations with the key `<kid>` (32 hex characters, compared case-sensitively with the `kid` as sent; the key need not exist yet); also `keymgmt/get/<kid>` and the key attestation of that key |
| `storage:disk<N>`, `storage:disk<N>:ro`, `storage:disk<N>:rw` | Unlocking (read-only or read-write) and locking disk `N` (0 or 1), PPA only |

A few endpoints are open (no token), some need any valid token but no particular scope, and most require a
specific scope and role. The next section lists them.

## Access matrix

Which token, scope and role each operation requires on an initialised device. "Any valid token" means any scope is
accepted. Roles: **U** local user, **M** master, **Ext** external authenticator. The
**HTTPS** column marks the operations that answer 418 over plain HTTP. On a device that is **not** initialised no
token can exist yet: the operations marked "init." below need none then, the others answer 409 (not initialised)
or 401.

| Operation | Token | Scope (any one) | Roles | HTTPS |
|---|---|---|---|---|
| **Authorization** | | | | |
| [`GET` / `POST /api/auth/token`](../reference/api-reference/authorization/user-authentication.mdx#getAuthToken) | none (`POST`: signed `auth` JWT) | - | issues U or M | - |
| [`GET` / `POST /api/auth/init`](../reference/api-reference/authorization/initialisation.mdx#getAuthInit) | none (`POST`: signed `init` JWT); not initialised only | - | - | - |
| [`POST /api/auth/ext/init`, `validate`, `mac`](../reference/api-reference/authorization/external-authenticator/registration.mdx#postAuthExtInit) | required | `auth:ext:pair`, `system:config` | U | - |
| [`POST /api/auth/ext/request`, `token`](../reference/api-reference/authorization/external-authenticator/authentication.mdx#postAuthExtRequest) | none (`token`: app-signed `authreply`) | - | issues Ext | - |
| **System** | | | | |
| [`GET /api/system/status`, `version`](../reference/api-reference/system/version-and-status.mdx#getSystemStatus) | none (`version`: optional, adds the SD card registers on PPA) | - | all | - |
| [`GET` / `POST /api/system/checkin`](../reference/api-reference/system/checkin.mdx#getSystemCheckin) | none (backend-signed `checked`) | - | - | - |
| [`GET /api/system/selftest`](../reference/api-reference/system/self-test.mdx#getSystemSelftest) | required (init.) | `system:config` | U, M, Ext | - |
| [`GET /api/system/config`](../reference/api-reference/system/configuration.mdx#getSystemConfig) | required, also before init | `system:config`, `logger:get`, `auth:ext:pair` | U, M, Ext | - |
| [`POST /api/system/config`](../reference/api-reference/system/configuration.mdx#postSystemConfig) | required (init.: bootstrap without token) | `system:config` | U, M | - |
| [`POST /api/system/config/provisioning`](../reference/api-reference/system/configuration.mdx#postSystemConfigProvisioning) (PPA) | none; not initialised only | - | - | - |
| [`GET /api/system/config/attestation[/<nonce>]`](../reference/api-reference/system/attestation.mdx#getSystemConfigAttestation) | required (init.) | any valid token | U, M, Ext | - |
| [`POST /api/system/config/attestation`](../reference/api-reference/system/attestation.mdx#postSystemConfigAttestation) without `kid` | required (init.) | any valid token | U, M, Ext | - |
| [`POST /api/system/config/attestation`](../reference/api-reference/system/attestation.mdx#postSystemConfigAttestation) with `kid` | required | `keymgmt:use:<kid>` | U, Ext | yes |
| [`GET /api/system/upgrade/usbmode`](../reference/api-reference/system/upgrade/firmware/low-level-usb-mode.mdx#getSystemUpgradeUsbmode) (both builds); [firmware](../reference/api-reference/system/upgrade/firmware/index.mdx#postSystemUpgradeUploadFw) and [management app](../reference/api-reference/system/upgrade/management-app.mdx#postSystemUpgradeUploadUi) upload / check / install (PPA) | required (init.) | `system:upgrade`, `system:config` | U, M, Ext | - |
| [`GET /api/system/reboot`](../reference/api-reference/system/reboot.mdx#getSystemReboot) | required (init.) | `system:config`, `system:upgrade`, `system:shutdown` | U, M, Ext | - |
| [`GET /api/system/shutdown`](../reference/api-reference/system/shutdown.mdx#getSystemShutdown) | required, also before init | `system:config`, `system:shutdown` | U, M, Ext | - |
| [`GET /api/system/defrag/check`, `start`](../reference/api-reference/system/storage-reclaim.mdx#getSystemDefragCheck) | required | `system:config` | U, M, Ext | - |
| **Key management** | | | | |
| [`GET /api/keymgmt/list[/…]`](../reference/api-reference/key-management/list-the-keys.mdx#getKeymgmtList) | required | `keymgmt:list` | U, Ext | yes |
| [`POST /api/keymgmt/search`](../reference/api-reference/key-management/search-a-key.mdx#postKeymgmtSearch) | required, except an anonymous `^` prefix search (pattern of at least 6 bytes, no `Authorization` header) while the configuration option `allow_keysearch` is on | `keymgmt:search`, `keymgmt:list`, `auth:ext:pair` | U, Ext | yes |
| [`GET /api/keymgmt/get/<kid>`](../reference/api-reference/key-management/get-a-public-key.mdx#getKeymgmtGetKid) | required | `keymgmt:get`, `keymgmt:gen`, `keymgmt:use:<kid>` | U, Ext | yes |
| [`POST /api/keymgmt/create`](../reference/api-reference/key-management/create-a-key.mdx#postKeymgmtCreate) | required | `keymgmt:gen` | U, Ext | yes |
| [`POST /api/keymgmt/import`](../reference/api-reference/key-management/import-a-key.mdx#postKeymgmtImport) | required | `keymgmt:imp` | U, Ext | yes |
| [`POST /api/keymgmt/derive`](../reference/api-reference/key-management/derive-a-key.mdx#postKeymgmtDerive) | required | `keymgmt:derive`, `keymgmt:gen` | U, Ext | yes |
| [`POST /api/keymgmt/update`](../reference/api-reference/key-management/update-a-key.mdx#postKeymgmtUpdate) | required | `keymgmt:upd` | U, Ext | yes |
| [`DELETE /api/keymgmt/delete/<kid>`](../reference/api-reference/key-management/delete-a-key.mdx#deleteKeymgmtDeleteKid) | required | `keymgmt:del` | U, Ext | yes |
| **Cryptography** | | | | |
| HMAC, OTP, ExDSA, encrypt / decrypt, wrap / unwrap, ECDH, KDF, ML-KEM, ML-DSA ([overview](../reference/api-reference/cryptography-operations/index.mdx)) | required | `keymgmt:use:<kid>` | U, Ext | yes |
| [X-Wing `encaps` / `decaps`](../reference/api-reference/cryptography-operations/post-quantum-cryptography/x-wing.mdx#postCryptoPqcXwingEncaps) | required | `keymgmt:use:<kid>` **and** `keymgmt:use:<ext_kid>` | U, Ext | yes |
| [`POST /api/crypto/hpke/seal`](../reference/api-reference/cryptography-operations/hpke.mdx#postCryptoHpkeSeal) | required | recipient `kid`: `keymgmt:use:<kid>` (X-Wing: also `<ext_kid>`); recipient `pubkey`: any valid token | U, Ext | yes |
| [`POST /api/crypto/hpke/open`](../reference/api-reference/cryptography-operations/hpke.mdx#postCryptoHpkeOpen) | required | `keymgmt:use:<kid>` (X-Wing: also `<ext_kid>`) | U, Ext | yes |
| [`GET /api/crypto/random[/<n>]`](../reference/api-reference/cryptography-operations/random.mdx#getCryptoRandom) | required (init.) | any valid token | U, M, Ext | yes |
| **Audit log** | | | | |
| [`GET /api/logger/key[/<nonce>]`](../reference/api-reference/audit-log.mdx#getLoggerKey) | required | `logger:get` | U, M, Ext | - |
| [`GET /api/logger/list[/…]`, `/api/logger/<file>`](../reference/api-reference/audit-log.mdx#getLoggerList) (PPA) | required | `logger:get` | U, M, Ext | - |
| **Storage** (PPA) | | | | |
| [`GET /api/storage/unlock[/ro\|/rw]`](../reference/api-reference/storage.mdx#getStorageUnlock) | required | `storage:disk<N>[:ro\|:rw]` (`/rw` needs `:rw`) | U, Ext | - |
| [`GET /api/storage/lock`](../reference/api-reference/storage.mdx#getStorageLock) | required | `storage:disk<N>[…]` | U, Ext | - |

Beyond the token, most operations also check the device state (409 when the device is not initialised, busy, or in
a failure state); the order of the checks is given with each operation and, for the request level, in
[Processing order](protocol.md#processing-order).

## Bearer token (JWT) {/* #bearer-token-jwt */}

Access control uses JWT bearer tokens, sent in the `Authorization` header with every call that needs one:

```http
Authorization: Bearer eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9.eyJzY29wZSI6ImxvZ2dlcjpnZXQi...
```

* **Issued by** [`POST /api/auth/token`](../reference/api-reference/authorization/user-authentication.mdx#postAuthToken)
  (local login, role `U` or `M`),
  [`POST /api/auth/init`](../reference/api-reference/authorization/initialisation.mdx#postAuthInit) (scope
  `system:config`, role `U`, valid 8 h) and
  [`POST /api/auth/ext/token`](../reference/api-reference/authorization/external-authenticator/authentication.mdx#postAuthExtToken)
  (paired authenticator app).
* **Signed** with HS256 and a per-boot session key held only by the device. Every token becomes invalid when the
  device reboots or is remotely locked (check-in action `L`); log in again then.
* **Lifetime** (`auth/token`, `ext/token`): the `exp` of the signed login request, at most 12 h ahead. When the
  request has no `exp` (or a non-numeric one, or exactly -1) the token is valid for 5 minutes; any other value in
  the past is refused with 401.
* **Always validated when sent.** The header is checked on every GET, POST and DELETE whenever it is present, also
  on operations that need no token. A malformed, oversized (more than 2048 characters after `Bearer `), wrongly
  signed, non-HS256 or expired token, a token whose JWT header has an `ecdh` member, or one without `sub` or with an
  empty `scope`, gives **401** with `WWW-Authenticate: Bearer realm="hem"`; the connection is closed and nothing is
  logged. Do not send a stale token to the open endpoints: it turns their reply into 401.
* **No token** is not an error by itself: each operation decides whether it needs one (401).

Claims of an issued token:

| Claim | Value |
|---|---|
| `scope` | The requested scope: a string, or an array of 1 to 8 strings (from `ext/token`: one approved value gives a string, more give an array) |
| `sub` | Role: `U` (user) or `M` (master) for local logins; base64 of the app's KID for an external authenticator |
| `iat` | Issue time (unix seconds) |
| `exp` | Expiry (unix seconds), see Lifetime above |
| `jti` | Base64 of a 32-byte device nonce identifying the token |
| `ctx` | Optional application context (up to 64 bytes UTF-8) given at login |
| `org` | Login context: the `Origin` header of the login request; absent without one, when longer than 128 characters, and in the `auth/init` token |
| `upt` | Login context: device uptime (seconds) at the login (`ext/token`: when the `authreq` was issued) |
| `v` | Login context version, `1` |
| `actx` | `ext/token` only: the authenticator app's context object, copied from its reply |

The login context (`org`, `upt`, `v`, `actx`) is reported by the device attestation
([`POST /api/system/config/attestation`](../reference/api-reference/system/attestation.mdx#postSystemConfigAttestation),
block `auth`), so a relying party can see how a token was obtained.

<Tabs>
<TabItem value="local-authentication" label="Local authentication">

```json
{
  "scope": "logger:get",
  "sub": "U",
  "iat": 1792922400,
  "exp": 1792922700,
  "jti": "1YU4YpnVy5rXauwxT2IXRX91hTCxaUEtGdOBK25zA40=",
  "org": "https://app.example.com",
  "upt": 512,
  "v": 1
}
```

</TabItem>
<TabItem value="external-authentication" label="External authentication">

```json
{
  "scope": ["keymgmt:list", "keymgmt:use:09bd0958e1499ecfd51ea62a3f49a84c"],
  "sub": "Qq/EGdvacmNrN6JFWVXglQ==",
  "iat": 1792922400,
  "exp": 1792923300,
  "jti": "koQ4YsCf3L4iTrl2py6g7t3jvV9pwwsIr6//F96OfYI=",
  "upt": 498,
  "v": 1
}
```

</TabItem>
</Tabs>

The signed **request** JWTs that clients send in request bodies (`auth` for the login, `init`, the check-in reply,
the authenticator replies) are a different kind of JWT: they carry the header member `"ecdh": "x25519"`, and their
HMAC key is the X25519 agreement between the sender's key (`iss`) and a device key. Such a JWT is never accepted as a
bearer token. Their `jti` must be an unused device nonce issued during the current boot, within its window (120 s
for `auth` and `init`); each nonce is accepted once, so get a fresh challenge for every request.

## Initial configuration `init` structure format {/* #init-structure */}

The initialisation argument `init` of
[`POST /api/auth/init`](../reference/api-reference/authorization/initialisation.mdx#postAuthInit) is a slightly
modified JWT. The modification is as follows:

* The header has an additional member `ecdh` indicating that the HMAC secret of the JWT is the result of an ECDH
  agreement, here `x25519` (Curve25519).
* The `iss` claim is the client's X25519 public key (any key pair of the client; it is not compared with
  `cfg.masterkey`). The device key of the agreement is the `spk` returned by
  [`GET /api/auth/init`](../reference/api-reference/authorization/initialisation.mdx#getAuthInit).
* The signature is `alg` HS256 (HMAC-SHA256) with the secret `X25519(iss_privatekey, spk)`; the device computes the
  same secret as `X25519(spk_privatekey, iss)`. The private keys never travel.

```json
// header
{
  "alg": "HS256",
  "typ": "JWT",
  "ecdh": "x25519"
}
// payload
{
  "jti": "oTb3agYAepgb5YB227tu+g1E50fjhIP6NU6NIbIW4u0=",
  "aud": "6d7ldUTY1tXhp4q131PcUY67rTND1cpUF4uUX1TYKgQ=",
  "exp": 1794586333,
  "iat": 1794582672,
  "iss": "XN0Ux6dYqEf1vzlIdHHQLcEg3PP/oU6RDEb0kAvVPgw=",
  "cfg": {
    "masterkey": "XN0Ux6dYqEf1vzlIdHHQLcEg3PP/oU6RDEb0kAvVPgw=",
    "userkey": "fv+xlt9YXgbBoWazrv7/VUxBUslhKRaMbTBd4qfcqRg=",
    "user": "John Doe",
    "email": "user@example.com",
    "hostname": "my.ence.do",
    "ip": "192.168.7.1/24",
    "storage_mode": 81,
    "storage_disk0size": 8388608,
    "dnsd": true,
    "trusted_ts": true,
    "trusted_backend": true,
    "allow_keysearch": true,
    "origin": "*",
    "gen_csr": true,
    "policy": ["pubkey_in_search", "pubkey_in_list"]
  }
}
// signature
<base64url HMAC-SHA256>
```

A few comments are needed here:

* `jti` is the `jti` received from `GET /api/auth/init`; it is accepted once, within 120 s. `exp` (optional) must
  not have passed; `aud` and `iat` are ignored (clients usually copy `spk` as `aud`).
* The objects inside `cfg` are common with the
  [Configuration](../reference/api-reference/system/configuration.mdx#getSystemConfig) endpoint (the same names,
  meanings and allowed values). Required: `user`, `email`, `masterkey`, `userkey`, `hostname`, `origin`,
  `trusted_ts`, `trusted_backend`, `allow_keysearch`, and on PPA also `ip`, `storage_mode`, `storage_disk0size` and
  `dnsd`. Optional: `ctx`, `cc_mode`, `policy`, `gen_csr`. A missing or invalid field gives 400 and leaves the
  device unchanged, so the request can be corrected and repeated.
* `masterkey` and `userkey` are the Administrator and User X25519 public keys, typically derived deterministically
  from the passphrases by the client application. They must be valid X25519 public keys (400 otherwise).
* `policy` (device policy: `raw_ecdh_enabled`, `pubkey_in_search`, `pubkey_in_list`) can be set only here; it is
  read-only afterwards.
* With `gen_csr` the device generates its TLS key and returns a certificate signing request.

The reply carries the `instanceid`, a first bearer token (scope `system:config`, role `U`, 8 h), the `genuine`
token (when the device can sign it), `reboot_required` when a reboot is needed and, with `gen_csr`, the `csr`. The initialisation is audit-logged as `LOG_TYPE_DEVICE_INITED`.

## Events and logs

Encedo HEM has an advanced logging mechanism. Every security-related event is logged: failed access control, all
key management operations, all operations with keys and secrets, logins, configuration changes and device state
changes. The log has built-in protection against tampering: every line is signed (Ed25519) with a per-file key,
which is itself certified by the device log key, and lines are numbered without gaps, so a deleted or modified line
is detectable offline with the public key from
[`GET /api/logger/key`](../reference/api-reference/audit-log.mdx#getLoggerKey).

On the PPA, the log is stored as one file per power-up and read with
[`GET /api/logger/list`](../reference/api-reference/audit-log.mdx#getLoggerList) and
[`GET /api/logger/<file>`](../reference/api-reference/audit-log.mdx#getLoggerFile); on the EPA, every line is
published over MQTT instead. Each line has the form `<seq>|<ts>|<type>|<result>|<subject>|<data>|<sig>`, with `type`
and `result` in hex; the format and the verification are described in
[Audit log](../reference/api-reference/audit-log.mdx#getLoggerFile). Logs cannot be deleted through the API.

Each operation's page lists the events it writes in its **Log entries** table. Replies 401 and 418 are never
logged, and most 409 replies are not either; the exceptions (e.g. a 409 from the key storage, a concurrent
configuration save, or an install that is already running) are listed in the operation's table. Events that occur
before the device is initialised are kept in memory and written only if the initialisation follows in the same
power-up.

#### Event type

| Event name & value | Hex | Description |
|---|---|---|
| `LOG_TYPE_KEY_INIT (0)` | `0` | Header line of every log file and key segment: the per-file signing public key, certified by the device log key (subject `v2`). |
| `LOG_TYPE_STARTUP (1)` | `1` | Device started. |
| `LOG_TYPE_REBOOT (2)` | `2` | Reboot performed. |
| `LOG_TYPE_SHUTDOWN (3)` | `3` | Shutdown performed; also the remote lock (`L`) and soft brick (`B`) of the check-in. |
| `LOG_TYPE_UPGRADE (4)` | `4` | Upgrade (firmware or management app) installed, or the switch to USB mode. |
| `LOG_TYPE_TRNG_FAILED (5)` | `5` | TRNG entropy test failed. |
| `LOG_TYPE_TLS_ERROR (6)` | `6` | Failed TLS handshakes. Since 1.3.1 they are counted: one line (result ERROR) with the last error code and the number of failures, written before the next other event or about 60 s after the first failure. |
| `LOG_TYPE_SELFTEST_PASSED (7)` | `7` | Self-test run: OK when all tests passed, FAILED when a test failed. |
| `LOG_TYPE_NON_SECURE_STATE (8)` | `8` | The device entered the failure (FLS) state. |
| `LOG_TYPE_LOGGER_LIST_LOG (9)` | `9` | Log files listed. |
| `LOG_TYPE_LOGGER_DELETE_LOG (10)` | `a` | PPA: an old log file removed automatically at power-up (subject `auto`, data = file id) when there are too many files or too little space. |
| `LOG_TYPE_LOGGER_READ_LOG (11)` | `b` | Log file read (downloaded). |
| `LOG_TYPE_FAILED_SCOPE_CHECK (12)` | `c` | Access `scope` or role check failed (subject = role, data = the required scope). |
| `LOG_TYPE_AUTH_SUCCESS_INTERNAL (13)` | `d` | Bearer token issued to the User or the Administrator (data = the granted scope). |
| `LOG_TYPE_AUTH_SUCCESS_EXTERNAL (14)` | `e` | Bearer token issued to an external authenticator. |
| `LOG_TYPE_AUTH_PAIRED_EXTERNAL (15)` | `f` | External authenticator registered (paired). |
| `LOG_TYPE_CONFIG_UPDATED (18)` | `12` | Device configuration updated. |
| `LOG_TYPE_RTC_SET (19)` | `13` | RTC (date and time) set for the first time since power-up; since 1.3.1 also a check-in that moves the clock by more than 60 s (data = new time, old time). |
| `LOG_TYPE_KEY_GENERATION (20)` | `14` | New key generated. |
| `LOG_TYPE_KEY_DELETE (21)` | `15` | Key deleted. |
| `LOG_TYPE_KEY_IMPORT (22)` | `16` | Key imported. |
| `LOG_TYPE_KEY_USAGE_PKEY (23)` | `17` | Reserved; not written by firmware 1.3.1 (each cryptographic operation has its own event). |
| `LOG_TYPE_KEY_INTEGRITY_ERROR (24)` | `18` | Key storage integrity check of the self-test (OK or FAILED, data = record counters). |
| `LOG_TYPE_KEY_ATTRIBUTES_CHANGED (25)` | `19` | Key attributes (label or description) updated. |
| `LOG_TYPE_KEY_DERIVE (26)` | `1a` | New key derived (data = new KID, parent KID). |
| `LOG_TYPE_DEVICE_INITED (29)` | `1d` | The device was initialised. |
| `LOG_TYPE_CRYPTO_HMAC_HASH (30)` | `1e` | Cryptographic operation executed: HMAC hash. |
| `LOG_TYPE_CRYPTO_HMAC_VERIFY (31)` | `1f` | Cryptographic operation executed: HMAC verify. |
| `LOG_TYPE_CRYPTO_EXDSA_SIGN (32)` | `20` | Cryptographic operation executed: ExDSA sign. |
| `LOG_TYPE_CRYPTO_EXDSA_VERIFY (33)` | `21` | Cryptographic operation executed: ExDSA verify. |
| `LOG_TYPE_CRYPTO_WRAP (34)` | `22` | Cryptographic operation executed: wrap. |
| `LOG_TYPE_CRYPTO_UNWRAP (35)` | `23` | Cryptographic operation executed: unwrap. |
| `LOG_TYPE_CRYPTO_ENCRYPT (36)` | `24` | Cryptographic operation executed: encryption. |
| `LOG_TYPE_CRYPTO_DECRYPT (37)` | `25` | Cryptographic operation executed: decryption. |
| `LOG_TYPE_CRYPTO_ECDH (38)` | `26` | Cryptographic operation executed: ECDH. |
| `LOG_TYPE_CRYPTO_PQC_MLKEM_ENCAPS (39)` | `27` | Cryptographic operation executed: ML-KEM encapsulation. |
| `LOG_TYPE_CRYPTO_PQC_MLKEM_DECAPS (40)` | `28` | Cryptographic operation executed: ML-KEM decapsulation. |
| `LOG_TYPE_CRYPTO_PQC_MLDSA_SIGN (41)` | `29` | Cryptographic operation executed: ML-DSA signature creation. |
| `LOG_TYPE_CRYPTO_PQC_MLDSA_VERIFY (42)` | `2a` | Cryptographic operation executed: ML-DSA signature verification. |
| `LOG_TYPE_SYSTEM_ATTESTATION (43)` | `2b` | Device or key attestation signed. |
| `LOG_TYPE_STORAGE_DEFRAG (44)` | `2c` | Key storage reclaim (defragmentation) requested, and its result at the next boot. |
| `LOG_TYPE_STORAGE_REPAIR (45)` | `2d` | Key storage repair: an interrupted key write cleaned up, or (FAILED) broken ranges of the key chain found at boot. |
| `LOG_TYPE_CRYPTO_KDF (46)` | `2e` | Cryptographic operation executed: KDF. |
| `LOG_TYPE_CRYPTO_OTP (47)` | `2f` | Cryptographic operation executed: HOTP / TOTP. |
| `LOG_TYPE_CRYPTO_PQC_XWING_ENCAPS (48)` | `30` | Cryptographic operation executed: X-Wing encapsulation. |
| `LOG_TYPE_CRYPTO_PQC_XWING_DECAPS (49)` | `31` | Cryptographic operation executed: X-Wing decapsulation. |
| `LOG_TYPE_LOGGER_KEY_ROTATE (50)` | `32` | Per-file signing key rotated (at the first event after a UTC day change); data = the next public key, followed by a new header line. |
| `LOG_TYPE_LOGGER_EVENTS_LOST (51)` | `33` | Events could not be logged (queue full, file not writable; EPA: MQTT broker unavailable); data = their number. |
| `LOG_TYPE_STORAGE_UNLOCK (52)` | `34` | PPA: disk unlocked (data = disk and `ro` / `rw`). |
| `LOG_TYPE_STORAGE_LOCK (53)` | `35` | PPA: disk locked (data = disk). |
| `LOG_TYPE_CRYPTO_HPKE_SEAL (54)` | `36` | Cryptographic operation executed: HPKE seal (data = `kid`, empty for a `pubkey` recipient). |
| `LOG_TYPE_CRYPTO_HPKE_OPEN (55)` | `37` | Cryptographic operation executed: HPKE open. |
| `LOG_TYPE_FAULT_RESET (56)` | `38` | New in 1.3.1. Written at boot after the previous run ended in a reset by a processor fault handler (result FAILED, data = fault kind and address). |
| `LOG_TYPE_CONFIG_RESTORED (57)` | `39` | New in 1.3.1. Written at boot when the device configuration failed its integrity check (a save interrupted by a power loss): OK = restored from its backup copy, FAILED = no usable copy, the factory defaults were loaded. |

Values 16, 17, 27 and 28 are not used.

#### Event result

| Result name & value | Description |
|---|---|
| `LOG_RESULT_OK (0)` | All went well. |
| `LOG_RESULT_FAILED (1)` | Execution failed. |
| `LOG_RESULT_ERROR (2)` | Cannot execute, e.g. a parameter error. |

## Status codes

This is the list of all API status codes of firmware 1.3.1 and their meaning. The error replies have an empty body
(`Content-Length: 0`). Exceptions: some 500 replies of the device attestation carry a short
tag ([`GET`](../reference/api-reference/system/attestation.mdx#getSystemConfigAttestation): `atecc_1` .. `atecc_5`, PPA;
[`POST`](../reference/api-reference/system/attestation.mdx#postSystemConfigAttestation): `atecc_6`, both builds); the 409 of
[`defrag/start`](../reference/api-reference/system/storage-reclaim.mdx#getSystemDefragStart) carries the reclaim
report; and the 400, 406 and 409 of
[`POST /api/system/config`](../reference/api-reference/system/configuration.mdx#postSystemConfig) carry its JSON
reply with `"updated": false`.

| Code | Description |
|---|---|
| `100` | Continue - interim reply to a request with `Expect: 100-continue`, sent before the body is read. |
| `200` | Operation successful - all done. Verify operations answer 200 with `"verified": false` for a signature or MAC that does not verify. The opposite is code 406. |
| `201` | Created - a background task has been started (`upgrade/check_fw`, `check_ui`). |
| `202` | Accepted - the background task is still running, retry later; `defrag/start`: reclaim accepted, the device restarts. |
| `204` | No content - reply to an `OPTIONS` (CORS preflight) request. |
| `400` | Incorrect argument(s) - input validation failed: body not JSON, a required field missing or of the wrong type, bad base64 / hex, wrong length, value out of range, invalid path argument. Also request-level errors: invalid or zero `Content-Length`, a folded header line or an `Origin` over 256 characters, a JSON body with more than 128 structural tokens or nested deeper than 8 levels, an invalid upload file name, a file upload on EPA. |
| `401` | Missing or invalid JWT\_TOKEN - the operation needs a token and none was sent, or the token sent is invalid, expired, malformed or too long (see [Bearer token](#bearer-token-jwt)); for the login, initialisation, pairing and check-in operations also an invalid signed request JWT or its `jti`. |
| `403` | Incorrect access scope - the scope or role check failed (normally audit-logged as `LOG_TYPE_FAILED_SCOPE_CHECK`); on the `/api/auth/*` operations that need it, the RTC is not set; a feature disabled by the device policy. |
| `404` | Not found - unknown path, a path with a method it does not have, a query string on a path that takes none, a PPA-only path on EPA; or the object (key, log file) does not exist. |
| `405` | Method not allowed - a method other than `GET`, `POST`, `DELETE` and `OPTIONS` (methods are case-sensitive). Sent before the headers are read; connection closed. Not listed per operation. |
| `406` | Operation failed - the operation could not be completed: a cryptographic operation failed, a flash write failed, an upload ended early, a remote authentication could not be verified, a padding error. |
| `408` | Not returned by any operation of the published API. |
| `409` | Incorrect internal state - the operation cannot be done in the current state: not initialised / already initialised, busy (software install or, on PPA, disk format: since 1.3.1 every `/api/` endpoint except `status` and `version`), failure (FLS) state, key already exists, read-only system record, key storage not ready or full. |
| `411` | Protocol error - a POST request without a `Content-Length` header. **Common.** |
| `412` | Protocol error - the `Origin` header is not allowed by the CORS allow-list (see [CORS](protocol.md#cors)). **Common.** |
| `413` | Protocol error - request body too big: JSON body over 7300 bytes, an upload without a file name or over 16 MiB (firmware image: 3 MiB). **Common.** |
| `414` | Protocol error - request URI longer than 1024 characters. **Common.** |
| `418` | TLS (HTTPS) connection required - the operation requires an encrypted TLS connection (key management, cryptography, key attestation). The status line has an empty reason phrase. |
| `500` | Internal server error - memory allocation, JWT / JSON construction, secure element or storage write failure. Rare; can be raised by an operation at any time. |
| `501` | Protocol error - a `Transfer-Encoding` header was sent (chunked bodies are not supported); send the body with `Content-Length`. **Common.** |
| `503` | Service unavailable - the device was soft-bricked by a remote check-in action (`B`): it stops accepting connections, and on a connection that is still open every request except `/api/system/checkin` is refused, until power-up (or until a later check-in lock `L` turns it into the lock state). Also the storage reclaim (`defrag/*`) when its work buffers cannot be allocated. **Common.** |

**Common** codes (411, 412, 413, 414, 501, 503) are returned by the request dispatcher before the operation runs,
for any request of the right kind (411 and 413 only for POST). On each operation's page they are listed in one
line under the response tabs instead of having a tab of their own. The dispatcher can also answer 400 (header and
`Content-Length` errors) and 401 (an invalid token was sent); these appear as tabs, because the operation itself
uses the same codes. In which order the dispatcher checks a request is described in
[Processing order](protocol.md#processing-order); which replies close the connection is described in
[Keep-alive](protocol.md#keep-alive).

## Examples

Let's make it straight - you need working examples, right?

So here they are: [https://github.com/encedo/hem-api-examples](https://github.com/encedo/hem-api-examples).

Enjoy :)
