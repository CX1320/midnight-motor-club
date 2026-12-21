# Midnight Motor Club on Steam

This folder builds Windows x64 and Linux x64 from the shared MMC checkout. The browser stays on its existing release path. The desktop shell serves only the offline asset list, disables web updates in the staged copy and opens device play. A Steam account has its own persistent Electron storage partition on each machine. Existing browser saves, Google accounts and Steam Cloud are separate. Do not advertise cross-save or online play.

## Build a private candidate

Use Node 24 with npm in this folder and a full game checkout. Rebuild the game's versioned offline manifest first if game files changed. Set the three variables to the numeric IDs from Steamworks.

```sh
npm ci
npm test
npm run build -- "$MMC_APP_ID" "$MMC_WINDOWS_DEPOT" "$MMC_LINUX_DEPOT"
```

Check out/preview.vdf only after a successful build. It maps the two packaged folders to separate depot roots in SteamPipe preview mode. No upload or release runs from npm. Keep staging, credentials, developer app ID files and build logs out of depots. Set the Windows launch executable to MMC.exe and Linux to MMC. Assign each depot to its OS and the developer package. Review the preview file lists before any private beta upload.

## Partner setup

- Create client-set achievements with icons. MMC_LICENCED (Road Legal) recognises a saved VicRoads licence. MMC_STREET_WIN (After Hours) recognises a settled Macca’s win.
- Import presence.txt as English Rich Presence localisation. Publish the partner configuration for testing.
- Use a standard gamepad layout for existing controller support. Test Steam Input, overlay focus, text entry, suspend and resume, shutdown, full-screen at 1280 × 800, hotplug and controller-only navigation on physical hardware.
- Test a clean install and an update in a private branch. Check save persistence, account switching, offline restart, wrong entitlement, both unlocks after restarting Steam, and friend-visible status. Check that the native Steam library loads on each target. Keep test entries in local garages separate from public progression.
- Review vehicle branding, music, imagery, third-party redistribution terms and the Steam content survey including any generated art. Replace testing copy before store review. Use actual gameplay captures and claim only tested features. Complete partner onboarding, store assets, pricing, build review and release scheduling separately.

[SteamPipe](https://partner.steamgames.com/doc/sdk/uploading) · [Achievements](https://partner.steamgames.com/doc/features/achievements) · [Rich Presence](https://partner.steamgames.com/doc/features/enhancedrichpresence) · [Content survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey)
