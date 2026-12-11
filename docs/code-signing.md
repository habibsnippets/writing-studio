# Signing and notarizing desktop releases

The release workflow already knows how to sign; it just needs credentials. Nothing in
`.github/workflows/release.yml` or `electron-builder.yml` has to change once the secrets
below exist — the "Configure code signing" step exports them only when they hold a value,
and exports `CSC_IDENTITY_AUTO_DISCOVERY=false` when they do not, so unsigned builds keep
working exactly as they do today.

Until you add them, users see Gatekeeper and SmartScreen warnings on first launch, and
macOS refuses self-updates (an unsigned app cannot apply one). See the "First-launch
warnings" section of the README.

## Secrets

| Secret | Required for | Value |
|---|---|---|
| `MAC_CSC_LINK` | macOS signing | Base64 of a Developer ID Application `.p12` |
| `MAC_CSC_KEY_PASSWORD` | macOS signing | Password for that `.p12` |
| `APPLE_ID` | Notarization | Apple ID email of the developer account |
| `APPLE_APP_SPECIFIC_PASSWORD` | Notarization | App-specific password from appleid.apple.com |
| `APPLE_TEAM_ID` | Notarization | 10-character Team ID |
| `WIN_CSC_LINK` | Windows signing | Base64 of an Authenticode `.pfx`/`.p12` |
| `WIN_CSC_KEY_PASSWORD` | Windows signing | Password for that file |

Set them with `gh secret set NAME < file`, or paste them in
**Settings → Secrets and variables → Actions**.

## macOS

Signing needs an [Apple Developer Program](https://developer.apple.com/programs/) membership.

1. In the developer portal, create a **Developer ID Application** certificate
   (Certificates → + → Developer ID Application). Download it and install it in Keychain.
2. Export it from Keychain as a `.p12` with a password.
3. Base64 it and store it:

   ```bash
   base64 -i DeveloperID.p12 | tr -d '\n' > mac-csc-link.txt
   gh secret set MAC_CSC_LINK < mac-csc-link.txt
   gh secret set MAC_CSC_KEY_PASSWORD --body 'the-p12-password'
   ```

4. Create an app-specific password at <https://appleid.apple.com> (Sign-In and Security →
   App-Specific Passwords) and set the three notarization secrets:

   ```bash
   gh secret set APPLE_ID --body 'you@example.com'
   gh secret set APPLE_APP_SPECIFIC_PASSWORD --body 'xxxx-xxxx-xxxx-xxxx'
   gh secret set APPLE_TEAM_ID --body 'ABCDE12345'
   ```

Notarization runs only when all three `APPLE_*` secrets are present; signing alone still
works without it, but notarized builds are the ones that open without a prompt.

Verify a downloaded build:

```bash
codesign --verify --deep --strict --verbose=2 "/Applications/Writing Studio.app"
spctl --assess --type execute --verbose=4 "/Applications/Writing Studio.app"
```

## Windows

Signing needs an Authenticode code-signing certificate (OV or EV) from a CA such as
DigiCert, Sectigo or SSL.com.

1. Export the certificate with its private key as a `.pfx` (or `.p12`).
2. Base64 it and set the secrets:

   ```bash
   base64 -w0 codesign.pfx > win-csc-link.txt
   gh secret set WIN_CSC_LINK < win-csc-link.txt
   gh secret set WIN_CSC_KEY_PASSWORD --body 'the-pfx-password'
   ```

3. Push a new version tag to rebuild.

EV certificates on a hardware token or cloud HSM cannot be exported to a file. Those need
a custom `win.sign` hook in `electron-builder.yml` that calls the vendor's signing tool
(for example SSL.com eSigner or Azure Trusted Signing), plus that vendor's credentials as
secrets — the `WIN_CSC_LINK` path above does not apply to them.

Verify a downloaded installer:

```powershell
signtool verify /pa /v "Writing-Studio-<version>-Setup-x64.exe"
```

## After signing

- Bump the version, tag it, and confirm the artifacts are signed from a clean download.
- A signed and notarized macOS build can apply updates from `latest-mac.yml`; unsigned ones
  cannot, and those users must update by hand.
- Windows SmartScreen reputation builds up over time per certificate, so warnings may persist
  briefly even on a correctly signed installer.
