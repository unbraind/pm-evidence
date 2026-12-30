# pm-evidence

Cite an exact passage on a pm item, then check whether the passage has changed.
A change tells you to review the citation. Freshness alone cannot establish
whether the citation supports the item.

## Start in an empty directory

`pm-evidence` is published on npm. You need Node.js 22.18+ and pm 2026.10.23+.
The built-in file and JSON readers require Linux with accessible procfs descriptor
links. You can use pm-evidence in a plain directory or a Git repository.

```sh
npm install "@unbrained/pm-cli@>=2026.10.23" pm-evidence
npx --no-install pm init --prefix pm --defaults --agent-guidance skip
npx --no-install pm package install ./node_modules/pm-evidence
npx --no-install pm evidence --help
```

For Bun, use `bun add "@unbrained/pm-cli@>=2026.10.23" pm-evidence` for the
first line and replace `npx --no-install` with `bunx --bun --no-install` in
the other lines. The package has no executable of its own. Installing the npm
dependency and activating the pm extension are separate steps. With pm already
available in an initialized project, `pm package install npm:pm-evidence` can
install and activate it directly.

## Cite and check one passage

Run these in the same directory. The first command prints the item ID. With the
prefix above, it is `pm-first-evidence`. In an existing tracker, use the ID your
create command prints or use an existing item ID.

```sh
npx --no-install pm create "Keep the review window" --type Decision --id first-evidence --acceptance-criteria "Allow two days for review"
printf '%s\n' '# Review policy' '' 'Allow two days for review.' '' 'Send a reminder.' > review-policy.md
npx --no-install pm evidence cite pm-first-evidence review-policy.md --lines 3-3 --root . --retain
npx --no-install pm evidence check pm-first-evidence --root . --read-only
printf '%s\n' '# Review policy' '' 'Allow three days for review.' '' 'Send a reminder.' > review-policy.md
npx --no-install pm evidence check pm-first-evidence --root . --read-only --diff
npx --no-install pm evidence affected --changed review-policy.md --depth 2
npx --no-install pm evidence show pm-first-evidence
```

The first check reports `current`. The second reports `changed` and shows the
old and new passage. Without `--read-only`, check records the result on the item.
Line ranges are one-based and inclusive. You can use `--heading "Review policy"`
for the first paragraph below a unique Markdown heading, or `--pointer /policy/name`
for a JSON value, instead of `--lines`. The root is relative to the directory
where you run pm. Choose sources you are allowed to store. Text selectors save
the quote and its anchor context. `--retain` also saves the original fragment for replay.

Commands use TOON by default. Add `--json` for JSON. A check without item IDs
scans the whole tracker. Check and affected share one read per source and default
to an 800-token estimate. Inspect `receipt` for omitted rows or incomplete source
results. Increase `--budget` to see additional rows. See the [limits and receipt
fields](ARCHITECTURE.md#command-and-sdk-behavior).

## Review and bind a citation

In the commands below, `pm` is the installed host. Use `npx --no-install pm` or
`bunx --bun --no-install pm` if it is only installed locally.

- Copy a citation ID from `pm evidence show pm-first-evidence`. Pass it to
  `pm evidence review pm-first-evidence --citation CITATION_ID --disposition invalid --reason "The policy now says three days"`.
  Choose `still-valid`, `re-anchored`, `superseded`, or `invalid`. Re-anchoring
  adds a new citation and keeps the original. Use a replacement selector if
  the new anchor is ambiguous.
- Run `pm evidence criteria pm-first-evidence --json` and copy a row's
  `criterion` and `revision`. Bind them with
  `pm evidence bind pm-first-evidence --citation CITATION_ID --criterion "Allow two days for review" --criterion-revision CRITERION_REVISION`.
  Run criteria again after editing the item or source.

## Share a retained citation

Sharing needs separate consent. Use a citation ID from show and the current
`revision` from `pm evidence bundle-target ITEM_ID --json`.

1. Grant consent on the source item with
   `pm evidence bundle-consent SOURCE_ID --citation CITATION_ID --expected-revision SOURCE_REVISION --consent granted`.
2. Run `pm evidence bundle-export SOURCE_ID --citation CITATION_ID --out selected.json --json`.
   Use a new filename. The bundle contains the selected retained bytes and their
   anchor context.
3. In the recipient tracker, get the recipient item's current revision with
   `pm evidence bundle-target RECIPIENT_ID --json`. Use the recipient revision for
   `pm evidence bundle-inspect selected.json --item RECIPIENT_ID --expected-revision RECIPIENT_REVISION --authorize`.
4. Run `pm evidence bundle-import selected.json --item RECIPIENT_ID --expected-revision RECIPIENT_REVISION --authorize --preview`.
   Remove `--preview` when you are ready to write. Read a fresh target revision
   after any edit or successful import.

See [portable bundle rules](docs/portable-bundles.md) for size limits, revoking
consent and SDK import and export.

## Use the MCP server

Start `pm-mcp` from the project directory with `PM_MCP_PROFILE=full`. Call
`pm_run` with these arguments to display evidence on the example item.

```json
{"action":"evidence show","args":["pm-first-evidence"]}
```

Put positional values in `args` and command flags in `options`. The core
profile does not expose `pm_run`.

## Other installs and reference

- Run `npm pack` in a checkout with dependencies installed. In the consuming
  project, use `npm install --ignore-scripts ./pm-evidence-VERSION.tgz @unbrained/pm-cli`
  or `bun add --ignore-scripts ./pm-evidence-VERSION.tgz @unbrained/pm-cli`.
  Replace `VERSION` with the emitted version and put the tarball in the consuming
  directory. Initialize and activate as above. The tarball and an approved Git
  revision both include compiled JavaScript and types. For a Git install, use
  `git+https://github.com/unbraind/pm-evidence.git#COMMIT_SHA` in place of the
  tarball, with the full commit hash.
- [SDK usage, commands, limits, and exit codes](ARCHITECTURE.md) covers custom
  readers, exact fragment resolution, read-only checks, and package development.
- [Public tracker measurements](docs/real-data.md) show how checks report changed,
  ambiguous and missing sources. [Record rules](docs/record-validation.md) describe
  validation and recovery.

For handoffs, cite the source and record the root you used. On resumption, run a
read-only check. Review changed or unavailable citations and record your
disposition and reason.
