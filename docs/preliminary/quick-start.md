---
title: "Quick Start"
description: "In order to start working with Encedo HEM, three basic steps need to be done. Here is a short guide on what and how :)"
---

## Order Encedo PPA online

Stay tuned - Order Now is scheduled to be launched soon.

Check [https://encedo.com](https://encedo.com) for details.

## Check the delivered device

:::info
The following section is derived from the "Acceptance procedures" from AGD\_PRE.1, one of the guides of the Common Criteria. Contact Encedo for more details or assistance.
:::

Due to the physical differences between the two possible configurations of the Encedo HEM (PPA or EPA, called the TOE, according to the Common Criteria terminology), the delivery and acceptance procedure is different and looks as follows:

1.  The Encedo PPA can be purchased online and is delivered via trackable delivery services, including courier delivery or postal mail. Due to the engagement of the 3rd party in the process of delivery, it is crucial to implement special security measures to guarantee correct delivery. The device (with embedded and secured TOE) is packaged into the box protected by a holographic void-type seal with a unique identification number.

    1. As part of the delivery procedure, prior to the shipment, the buyer is informed of the seal number, the order number, and the shipment/tracking number (waybill).
    2. After the delivery, the buyer can verify those numbers as part of the proof that the package has not been tampered with (opened, swapped, or misdelivered). The link to the specially-crafted website with those unique numbers is programmed into the NFC chip (the NFC is located inside the package and cannot be reprogrammed or replaced). The website itself is a single HTML file with embedded JavaScript variables holding encrypted delivery details. Access to the data is secured by a PIN code, sent to the buyer after shipment. The file is stored on a public IPFS network, a special type of peer-to-peer network where each file is addressed (handled) by content hash rather than the filename. In other words, any change to the file content will change the address. Since the user receives a link to validate the delivery offline (by scanning the NFC chip attached to the package with an ordinary smartphone), the entire validation process is also offline.
    3. If the website is correctly displayed by the web browser (which means the file is unchanged and the PIN is correct), and the website presents valid data (e.g. order number is correct, the waybill matches the one on the envelope and the package box has a valid security sticker) and the package has no signs of been tamper with (package and security sticker is intact) the user can accept the delivered TOE hardware as genuine.

2. The Encedo EPA can only be ordered from the Encedo sales team.
   1. The device case is secured by a holographic void-type seal with a unique identification number, which verifies that the metal box has not been opened after initial assembly and configuration on the Encedo side.
   2. After the initial configuration, the _Delivery Note_ is printed and placed into an envelope secured by a security sticker. The data on the _Note_ includes sensitive administrative information, such as passwords, domain names, Ethernet MAC addresses, and details about the device model. The device and the Delivery Note are packaged into a carton box secured by a void-type security tape and handed over to the other member of the Encedo team for delivery (no third-party involvement in the delivery process).
   3. On the buyer's side, the package, the _Delivery Note_, and the device's physical integrity can be verified to assure the delivered TOE hardware is genuine.

## Initiate the device

As a happy new owner of Encedo PPA, the process of initialising the device is as simple as opening your web browser and following the instructions from the device box - enter encedo.com/start to begin.

If you are a developer and want to integrate Encedo HEM on your own, follow the [API Reference](../reference/api-reference/index.mdx) section of the [Initialisation](../reference/api-reference/authorization/initialisation.mdx) to begin working with the Encedo HEM API. In short:

1. Check the state of the device with [`GET /api/system/status`](../reference/api-reference/system/version-and-status.mdx#getSystemStatus). A fresh device answers with `"inited": false`; `ts` is missing until the real-time clock is set.
2. Set the clock with a [check-in](general-information.md#what-is-a-check-in-procedure): the initialisation needs it.
3. Initialise the device with [`GET` and `POST /api/auth/init`](../reference/api-reference/authorization/initialisation.mdx#getAuthInit) (see the [`init` structure](general-information.md#init-structure)). The reply carries a first bearer token.
4. Log in with [`GET` and `POST /api/auth/token`](../reference/api-reference/authorization/user-authentication.mdx#getAuthToken) to get tokens with the scopes your application needs (see [Users, roles and access scope](general-information.md#users-roles-and-access-scope)).

A fresh device status, read over plain HTTP by IP address before the clock is set (EPA example):

```json
{
  "inited": false,
  "https": false,
  "hostname": "_unknown_.cloud.ence.do",
  "ctx": 0,
  "uptime": 37,
  "temp": 29,
  "fls_state": 0,
  "cc_mode": 0
}
```

An initialised PPA with the clock set, read over HTTPS:

```json
{
  "ctx": 0,
  "uptime": 512,
  "ts": "2026-10-25T10:00:00Z",
  "time": 1792922400,
  "storage": ["7811071:rw", "7811071:-"],
  "temp": 31,
  "fls_state": 0,
  "cc_mode": 0
}
```

`fls_state` must be 0; any other value is a failure state (see [Troubleshooting](general-information.md#troubleshooting)).

## Validate configuration version

To validate the current version of the firmware and hardware, query the device API `GET /api/system/version` [endpoint](../reference/api-reference/system/version-and-status.mdx#getSystemVersion) to retrieve the version information. It needs no token. The expected values are presented in the two tables below for each configuration.

#### Encedo PPA version:

| Object | Value | Version |
|---|---|---|
| `hwv` | "PPA rev 2.2" | 2.2 |
| `blv` | "Encedo Secure Bootloader v2.0.2" | 2.0.2 |
| `fwv` | "Encedo nGINE FW v1.3.1" | 1.3.1 |

#### Encedo EPA version:

| Object | Value | Version |
|---|---|---|
| `hwv` | "EPA rev 1.0 @_x_"<br /><br />_(‘x’ denotes the slot of the HEM chip in the EPA module, 0..15)_ | 1.0 |
| `blv` | "Encedo Secure Bootloader v2.0.2" | 2.0.2 |
| `fwv` | "Encedo nGINE FW v1.3.1" | 1.3.1 |

The bootloader fields (`blv`, `blk`, `bls`, `blc`) are reported only when the bootloader and the firmware are signed by the same publisher. Release builds also report `fwc` (and `blc`), the content identifier (CID) of the released image, which you can compare with the published release.

Example reply of a PPA release build:

```json
{
  "hwv": "PPA rev 2.2",
  "fwv": "Encedo nGINE FW v1.3.1",
  "fwk": "un9NTSLCRnLDkS/ixTG5HICVH9wzPncpLnCKk9/ZsHc=",
  "fws": "XgMKbax7cifkMWC8ZFypcBghcj/akwbI6E3CCMieAnoUjWdrvw4IO4RHfqfisvxGfBbFyHJniTVRorjfw7cWtg==",
  "fwc": "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
  "blv": "Encedo Secure Bootloader v2.0.2",
  "blk": "6d7ldUTY1tXhp4q131PcUY67rTND1cpUF4uUX1TYKgQ=",
  "bls": "7c5ee794usph3MBmjgiyW4hFzxC3A8NCv4SQrmmhyHxuJA9RI9TZZnzEZjWwiFkxr2b2lX/gIRmMcmjp8Qa4Dg==",
  "uis": "2W/AbJwPedopPVrMvEXjxvAgZ2+goyuAly0mQF9ymDs="
}
```

:::warning Devices with an earlier firmware
Firmware 1.3.1 cannot read a key storage written by an earlier firmware. After upgrading a device that was initialised with an earlier version, wipe it and initialise it again (see [What's new](whats-new.md) and [Troubleshooting](general-information.md#troubleshooting)).
:::
