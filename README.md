# Holiday Hack Challenge 2026 report

This is the Hugo source for a security assessment and illustrated account of the SANS Holiday Hack Challenge 2026. The original `rjohnsen` investigations and the later `reedphish` AI-assisted investigations are identified in the articles and [methodology](content/methodology/_index.md). The [security assessment](content/report/_index.md) links customer-facing findings to their technical evidence.

## Review locally

The site uses the Blowfish theme as a Git submodule. Initialise it after cloning:

```powershell
git submodule update --init --recursive
```

The installed Hugo **extended** edition can serve the source locally. On this Windows workstation, Hugo is installed in Debian WSL:

```powershell
wsl -d Debian --cd /mnt/c/Devel/hhc-2026-private hugo server --bind 127.0.0.1 --port 1314
```

The configured `baseURL` is a local preview URL. It is overridden for every release build.

## Produce a release build

Supply the actual HTTPS address at whose **root** the report will be hosted. The content uses root-relative links, so a project subpath requires a separate link conversion before release:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\scripts\build-site.ps1 -BaseUrl 'https://<your-domain>/'
```

The script checks article, hint, achievement and agent-evidence coverage, builds `dist/`, then checks internal page, image, download and fragment links. It rejects placeholder and local preview URLs in the output. Publish **only the contents of `dist/`** to the matching address. Re-run the checks after any change to content, theme or deployment path:

```powershell
node scripts/verify-content.mjs
node scripts/verify-site.mjs dist
```

The current theme submodule declares compatibility with Hugo 0.166–0.169 extended. Hugo 0.170.1 also built the site during this review, but emitted a compatibility warning. Use a supported Hugo version for the final release or recheck the theme against the chosen version before deployment.

## Source and evidence

- `content/articles/` holds the objective reports, in playthrough order. Every technical report places its in-game hints beside the investigation.
- `content/field-guide/` holds the game story, map, translation journal, items and achievements.
- `static/images/`, `static/characters/` and `static/resources/` contain the published visual and supporting artefacts.
- `static/resources/agent-objective-evidence.json` is a compact, derived ledger of 14 objective lifecycle records from the separate `HHC2026` agent repository. Regenerate it locally with `node scripts/derive-agent-evidence.mjs ../HHC2026` if both repositories are available. Its `badge_import` entries do not establish an independently executed solution.
- `content/methodology/agent-source.md` explains the selected agent source and offline tests published under `static/resources/agent/`.

The report source is the reviewable artefact. Hugo's generated `public/`, `dist/` and cache files are ignored by Git.
