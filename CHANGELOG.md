# Changelog

All notable changes to this project will be documented in this file.

## [Unreleased]

Initial release.

- `Webauthn`: registration and login options in the JSON forms of the browser API (`getCreationOptions`,
  `getRequestOptions`), their verification (`verifyRegistration`, `verifyAuthentication`), and the record of a stored
  key (`createCredentialRecord`), on `@simplewebauthn/server`; EdDSA, ES256 and RS256; user verification required,
  discoverable keys, no attestation, `credProps` asked at enrolment.
- `WebauthnConfig`: relying party identifier and origin, from the options or from the request; timeout, challenge
  length and lifetime. `WebauthnModule.forRoot()` and `forRootAsync()`.
- `PasskeyChallenges`: single-use challenges bound to their purpose (`ChallengePurpose.ENROL`, `LOGIN`) and to their
  owner, kept in the cache of NestJS (`CACHE_MANAGER`).
- `IPasskey` and `AbstractPasskey`: the passkey model on `@blackcube/active-record`, everything but its owner, which
  the application maps on its own column.
- `AbstractPasskeyGuard`: login guard; the application gives how to find a passkey and how to refuse, its handler
  receives the verified passkey.
- `PasskeyDevicesRefresh` and the command `webauthn:refreshDevices <path>` (`@blackcube/nestjs-webauthn/command`,
  nest-commander): the AAGUID registry shipped in the package, icons written in the given directory, models in
  `passkeyDevices` (`PasskeyDevice`).
- Samples to copy: the tables `passkeys` and `passkeyDevices` (the ones of `blackcube/webauthn`), a `Passkey` model, a
  `PasskeyGuard`.
- Documentation: `docs/` for developers, `llm-doc/` for LLMs, shipped in the package.
- Tested against the reference ceremonies of `blackcube/webauthn`, captured with Chromium and verified by
  `@simplewebauthn/server`, on a real database and a real Redis, no mock.
