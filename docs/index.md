---
slug: /
title: "Welcome"
---

<div className="doc-cover">

![Encedo HEM](/img/welcome-cover.jpg)

</div>

## Welcome to Encedo HEM API

Welcome to Encedo HEM API! Encedo HEM is a commercial version of the Common Criteria certification pending product `Encedo nGINE HSM v1.0`.

The Encedo HEM is a general-purpose, natively Internet-oriented hardware security module (HSM) that provides advanced key management and cryptography functions, classic and post-quantum, operating on the keys it manages. The HEM communicates with host systems through its network interface (Ethernet over a USB connection) and supports a RESTful HTTP(S) based API.

This documentation describes the API of firmware **1.3.1** (`Encedo nGINE FW v1.3.1`). The documentation of firmware 1.2.2 remains available in the version menu.

There are two possible configurations (physical implementation) on the market:

* Encedo PPA (Personal Privacy Assistant), USB thumb drive size form factor, and
* Encedo EPA (Enterprise Privacy Appliance), 19” rack mount network appliance.

![Encedo EPA 4 nodes versions](/img/PGC_1400.jpg)

![Encedo PPA in the spotlight](/img/PGC_1323.jpg)

## Disclaimer

Think of Encedo HEM as your digital front-door key. Without it, your most valuable assets remain locked away. DO NOT LEAVE YOUR ENCEDO HEM UNATTENDED.

## Want to jump right in?

Feeling like an eager beaver? Jump into the quick-start docs and get making your first request:

<ContentRef id="preliminary/quick-start" />

## Want to get general information?

Get general information first before deep diving into API details.

<ContentRef id="preliminary/general-information" />

## What's new in 1.3?

New operations (random bytes, KDF, OTP, X-Wing, HPKE, attestation, storage reclaim), the security hardening of 1.3.1 and what to do when upgrading from 1.2.2:

<ContentRef id="preliminary/whats-new" />

## Want to deep dive?

Dive a little deeper and start exploring our API reference to get an idea of everything that's possible with the API:

<ContentRef id="reference/api-reference/index" />

See what each cryptographic and key-management operation does inside the device, one figure per variant:

<ContentRef id="reference/crypto-flows/index" />

## Have you found a bug?

Do not hesitate to contact us! Here is how to do this securely.

<ContentRef id="security/report-an-issue" />
