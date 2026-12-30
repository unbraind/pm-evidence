# pm-evidence architecture

Evidence is external context used to justify a native item. This package checks exact bytes, not semantic truth. It has no model, network adapter, daemon, git invocation or hosted service.

## Descriptor and selectors

A descriptor contains `provider`, root-relative `source`, SHA-256 UTF-8 content `revision`, `selector` and an exact text `anchor`. The caller supplies the root each time; roots and resolved filesystem paths are never persisted or returned. The digest covers the entire coherent source snapshot. A git blob identity is optional in the proposal; this implementation always uses content digests, so there is no git dependency.

Line ranges are one-based, inclusive, with the cited quote and up to 24 neighboring characters on each side. Newline bytes within the fragment are significant. The line terminator after the final selected line is outside the fragment. UTF-8 BOMs are preserved; malformed UTF-8 refuses. Markdown supports ATX headings and blank-line-separated paragraphs; CLI selects the first paragraph, the SDK can select a one-based paragraph ordinal. It is not a complete Markdown parser. JSON pointers implement RFC 6901 (`~0`, `~1`), strict array indexes and own properties. JSON selection validates the entire document with a bounded, lossless value-span parser, then hashes the exact UTF-8 bytes of the selected value. Number lexemes are never converted to IEEE-754 doubles: 9007199254740992 and 9007199254740993 remain different. Internal whitespace, string escape spelling, numeric spelling and object member order remain significant; whitespace outside the selected value does not affect freshness. Duplicate decoded object keys are ambiguous, and more than 256 nested containers refuse. New pointer descriptors carry jsonEncoding: source-bytes-v1. Legacy descriptors without that exact marker require explicit re-anchoring after a source revision change; prior lossy digests are never silently upgraded.

Resolution first counts every exact quote occurrence, including overlaps. One exact quote is accepted only when both saved immediate surroundings match at its current location. Quote text alone never establishes passage identity. Heading anchors additionally store and match the full ATX section ancestry, so an unchanged example cannot replace a changed policy paragraph. Legacy heading records without section ancestry can be accepted only at their unchanged whole-source revision; source changes require explicit re-anchoring. Multiple hits are ambiguous even at the original line. There is no fuzzy matching. If the quote is absent, uniquely matching exact surrounding boundaries can identify a changed fragment. Empty boundaries mean the original file edge. Repeated boundaries are ambiguous; absent or reversed boundaries are missing. The original selector is never silently rewritten. Explicit re-anchoring follows the uniquely resolved current fragment, or uses a caller-provided replacement selector, and creates a separate citation from one coherent current snapshot while retaining the original and its reviews. A heading citation keeps its saved section scope across re-anchoring even when its new structural locator is a line range.

## Two axes

Resolution: `resolved`, `missing`, `inaccessible`, `ambiguous`, `unsupported`.
Freshness: `current`, `changed`, `unknown`.

Freshness compares selected fragment digests, independently of the source digest. An outside edit or movement that preserves the saved quote, surroundings and section ancestry is resolved/current with `sourceChanged: true`. Movement that changes the saved passage context requires review even when the quote survives. Ambiguous or unavailable current fragments have unknown freshness. `check({revision:'cited'})` verifies retained original bytes: resolution can be resolved while freshness is changed against the current fragment. `currentResolution` preserves current availability even during historical replay. Without retained bytes, historical resolution is missing. A caller cannot reconstruct original evidence from today's bytes. Ordinary checks do not automatically fall back to historical bytes.

## Native storage and writes

One registered optional string field, `evidence_state`, contains version 1, an evidence revision counter and citations. Native items, relationships, comments, settings and append-only history remain SDK-owned. This is a package field, not a competing core metadata reference or entry-ID schema. A citation includes fragment digest, descriptor, item/author/time provenance, observations, optional base64 retained fragment and compact last check. Citation IDs are deterministic fingerprints of item, descriptor and digest. Review IDs fingerprint citation, author, disposition, reason and replacement. Identical retries deduplicate; distinct reviewers remain distinct. Cite and re-anchor retries match genuine producer IDs by canonical descriptors and fragment digests, preserving legacy IDs, source spellings, reviews and retained-byte upgrades. Foreign IDs are not adopted by this compatibility match. Reuse stays within the owning item and provider. An exact ID wins; otherwise the first qualifying genuine legacy alias in the persisted citation array wins. Reordering that array intentionally changes the fallback alias. The matcher does not sort aliases or rewrite their descriptors. Store admission validates the owner before matching; provider identity is part of both the descriptor comparison and producer fingerprint. Authorized bundle imports explicitly rebind IDs to the target owner while retaining provider identity and origin.

`citation-schema.ts` is the sole runtime citation/selector/ancestry shape and the source of their inferred TypeScript contracts. Producers validate before recording and readers use the same schema. Built-in file/JSON source writes, comparisons and cache keys use `sourceIdentity` for lexical normalization; legacy descriptors remain readable without rewriting their persisted spelling or identity. Custom providers use the same function to remove redundant leading `./` prefixes idempotently (a dot-only root becomes `.`); one guard prefix remains when the opaque suffix begins with `/` or a drive designator, while preserving opaque suffixes including repeated separators, interior dots and trailing separators. Source-derived content remains literal, with source-size bounds; ancestry is not an identifier and can contain tabs and long Unicode headings. Envelope parsing is separate from entry parsing so one malformed citation cannot quarantine its siblings. Verification reports each malformed entry with its position and a typed remedy. Observation recording shares the existing SDK CAS/retry path and validates the complete resulting record. Valid siblings still resolve; a malformed complete state refuses recording with a schema remedy and preserves all existing bytes. A foreign outer envelope still refuses as an item-level boundary.

Changed-source operand validation is configuration-owned and completes before tracker enumeration. `changedSourceFilter` uses `sourceIdentity` to precompute both built-in and opaque identity sets once; the citation loop only consumes those sets. A configured custom adapter makes the custom domain mandatory, preserving traversal refusals before any source read. Operands valid only in that domain are explicitly listed in `scope.customOnlyChanged` and do not select built-in citations. Without custom adapters, the built-in domain is mandatory and any custom-inapplicable operand is listed in `scope.builtinOnlyChanged`. The verdict and restrictions depend on configuration and operands, never on stored provider presence or order. SDK, CLI, JSON/TOON and packed consumers share this path; legacy descriptors are not rewritten.

Schema registration goes through the SDK. Attribution uses SDK `selectImportAuthor` with SDK settings. Changes use public SDK `mutateItem`, whose callback runs under the target item's fenced lease. The callback compares the exact previous `evidence_state`, including an absent field, and verifies authoritative SDK history against the locked document. Binding additionally revalidates the requested criterion generation under that same lease. Wall-clock timestamps never authorize writes. A first cite therefore has the same protection as later reviews, retained-byte upgrades, re-anchoring, binding and check recording.

The callback changes only the package field, additive source links and compact native comments. Source discovery uses SDK artifact identities to add only absent path/scope pairs; existing file annotations, including missing or empty notes, remain native-owned. The current locked document supplies the ownership set, and the file field is omitted from the mutation when no identities are added. SDK annotation parsing and linked-artifact deduplication retain native semantics; existing relationships and all unrelated metadata remain in the locked document. SDK persistence handles normalization, history, rollback, lease fencing and release. Eight exact-state attempts bound contention; explicit expected evidence revisions refuse stale callers. No package code writes tracker files directly.

`check` records a compact last observation by default. SDK callers can request `record:false`, and CLI callers `--read-only`, for read-only checks. Recording re-reads each target through the SDK and fences on both the numeric evidence revision and the exact envelope captured before verification. A replay retaining the counter still conflicts when its envelope changes. Retries rebuild current state; they never apply frozen observations to a revised target. There are no package transaction journals or content/timestamp idempotency keys. Domain-level citation/review/binding identities and fresh target reads make retries idempotent, including after older inputs are restored. Skipped recording reports an incomplete receipt with a typed remedy.

Read-only criterion facts compare the current envelope and independently reconstructed criterion generations after source verification. Criterion edits and edit/restore cycles are detected even when `updated_at` repeats. The fixed-clock adversarial suite exercises six writer paths at eight store boundaries, first-write races, criterion revisions and CLI JSON/TOON consumers on shared non-git trackers.

The pinned SDK's atomic mutation API takes a tracker root rather than an injected remote client. This MVP is proven for filesystem trackers with and without git. Reads may reuse an active host client; remote backend mutation conformance is not claimed. A future backend-aware atomic SDK API is required before making that claim.

## Limits and completeness

Built-in file and JSON readers require Linux with accessible procfs descriptor links. They canonicalize the selected root and source, reject escaping parents, absolute identities and symlink escapes, require regular readable files, and use no-follow/nonblocking opens. Immediately after opening and again after reading, they read the kernel target of /proc/self/fd/<fd>, verify that target and its real path remain inside the canonical root, and compare the target stat device/inode with fstat of the opened descriptor. Discovery and post-read metadata must also agree (device, inode, size, mtime and ctime). A parent symlink swap cannot authorize an external descriptor even when the pathname is restored after post-read stat. The race acceptance fixture reproduces that precise swap/restore sequence using real directories, symlinks and no-git trackers. If the platform, procfs link or descriptor verification is unavailable, the read refuses; there is no path-only or weaker fallback mode. Other platforms need a trusted custom adapter offering equivalent guarantees. The threat model includes concurrent untrusted pathname/parent-directory replacement, while trusting the Linux kernel, the procfs mount and the caller-selected canonical root. This is not a sandbox against kernel compromise or a caller-authorized adapter that deliberately bypasses containment.

Default cap: 1 MiB/source and 5 seconds/read. SDK caps can increase to 16 MiB and 60 seconds. Reads are bounded in memory and check cancellation at read boundaries. Custom adapters receive the same root/cap/signal contract and must provide a coherent SHA-256 content revision; their side effects and source authorization are caller-owned. The deadline bounds returned work even if a custom adapter ignores cancellation. Source bytes are read internally to compute the content revision; only fragments requested with `diff` enter output.

Each check or affected invocation owns a provider/source promise map. The root, adapters and read limits are captured for that invocation; adapter results are copied into immutable snapshots. All selectors, including citations pinned to different older revisions, resolve against those same current bytes. Refusals are shared too. Provider keys are never conflated, and no snapshot persists between invocations. The map is bounded to 10,000 sources and 64 MiB of retained UTF-8 bytes. A strict boundary rejects sparse arrays, non-finite/out-of-domain limits and malformed citation operands before use. Foreign envelopes are skipped without being overwritten.

Cancellation races the source read even when a custom reader ignores its signal, clears the deadline/listener, and returns `canceled:true` with an explicit incomplete receipt. It cannot stop arbitrary caller-owned adapter side effects. Pending source verification does not publish observations. Cancellation during recording skips subsequent targets and reports any committed observations. `receipt.verification` includes guarded read-attempt counts, unique sources, checked citations, recording/skip/foreign counts and typed skip remedies; all counters are finite integers in 0–10,000. Counters enter the same final-envelope budget calculation as rows, so withholding rows never hides source work or incompleteness.

The default check/affected budget is 800 estimated tokens. The estimate is the larger rendered host TOON/pretty JSON byte count divided by four, rounded up, including the omission receipt and its own counter. It is not a model tokenizer. Oversized packets keep a deterministic prefix and exact omitted row count. A budget too small for the receipt refuses. Source checks still cover the selected scope when output rows are omitted.

Affected uses `listAllComplete` and `certifyCompleteListResult`; incomplete corpus reads refuse. SDK `RelationshipGraph` supplies hierarchy and dependency paths. A projection reverses hierarchy edges so parents and incoming dependents share one traversal. Changed and unresolved evidence both require explicit review; current evidence does not. Paths are bounded by depth (default 2, maximum 16) and traversal limit (default 100, maximum 10000) per citation. `sourceComplete:false` and `complete:false` disclose unknown evidence or unexpanded graph frontiers. `omitted` counts enumerated rows withheld by the output budget; nodes beyond a traversal bound have unknown counts and are not included in that number. `scope` records item/citation denominators and requested traversal bounds. The result never claims global exhaustive impact from a partial source or traversal.

## Privacy and inert rendering

Only explicit `--retain` stores replay bytes. Text selectors necessarily store their exact quote/context to relocate evidence even without retention; retained replay is a separate verified copy. Source anchors and retained bytes are excluded from routine show/check output. `--diff` contains labeled `source-data` arrays; control bytes are escaped so ANSI cannot alter terminal output. Source content never becomes a command, callback, instruction, exception message or automatic upload. Diagnostics are package-owned text with remedies. Hashes and relative identities can still reveal equality and filenames; choosing sources and committing tracker evidence remains an explicit caller decision.

## Complete-state write/read law

Portable bundles use `Store.exchange`: one native `mutateItem` lease covers verified history reads, authorization, current-state planning and optional evidence publication. The history length and final SDK record/after hashes define the authorization generation. SDK `skipNoop` preserves item/history bytes for inspection, preview and unchanged retries. Export reads current consent under that same lease. Import preflight and apply invoke the same planner; apply repeats authorization and planning after schema registration. There are no multi-target dependencies or package journals. Native comments and additive artifact links share the same writer projection as existing evidence CAS commits. Bundle policy and entry projections derive from the shared citation producer schema; imported entries keep `origin` while native ownership is rebound to the existing target. See [portable bundle contracts](docs/portable-bundles.md).

All evidence writes converge on the shared native writer projection and the exported `validateRecord`. The serialized value is the full validated copy, guarded by the same SDK conditional mutation; retries rebuild from fresh SDK state. Preflight validation occurs before schema registration, which is followed by a fresh target read. Readers reuse the same validator, with per-citation isolation during verification. Schema refusals include a field, limit, observed number/type and remedy; no invalid complete state is republished. [Boundary evidence and write-path audit](docs/record-validation.md) describe the seeded mutation law and exact tracker-byte checks.

## Command and SDK behavior

Choose exactly one cite selector: `--lines 3-5`, `--heading "Release policy"` (first paragraph below a unique ATX heading), or `--pointer /policy/a~1b` (JSON key `a/b`). An empty pointer selects the JSON root. JSON digests preserve exact selected value bytes, including large integer and exponent lexemes, internal whitespace and escape spelling. Duplicate decoded keys refuse as ambiguous; older lossy JSON records require explicit re-anchoring after source changes. Line ranges are inclusive and one-based. Quotes can move only with matching saved surroundings and, for Markdown headings, matching section ancestry; an unrelated surviving example never proves a cited passage current. Duplicates refuse as ambiguous. Changes inside a fragment can be located by unique exact surrounding boundaries. No fuzzy re-binding occurs.

`check` without item IDs reads the certified full tracker. Multiple IDs are accepted. `--diff` returns only changed fragment data, with escaped controls, never whole documents. Original diff lines are available only with retained bytes. It records each citation's last check through SDK mutations; use `check(...,{record:false})` for an entirely read-only SDK journey.

## Coalesced source verification

`pm evidence check --read-only --root . --budget 800 --json` resolves all citations to each authorized provider/source against **one immutable snapshot per invocation**, even across items and different cited revisions. Fifty citations into one unchanged document require one guarded source-read attempt. Successful snapshots and refusals are shared; a later check reads afresh. Provider identities stay separate, including custom overrides of file or JSON readers. No persistent source cache or new source authority is added. `affected` shares the same read behavior.

`receipt.verification` exposes `sourceReads` (guarded snapshot attempts, including refused attempts), `sources` (unique requested provider/source pairs), `checked`, `canceled`, `recordedItems`, `skippedItems`, and `foreignItems`. These counts cover the enumerated check, including rows omitted by the output budget. Missing, racing or ambiguous evidence makes `sourceComplete:false`. `complete` additionally requires no omitted rows. Source races return typed row `code` and `remedy` values with no mixed-revision fragments.

Cancellation through an SDK `AbortSignal`, or SIGINT/SIGTERM while the CLI check is active, returns an explicit incomplete receipt, including when an adapter ignores its signal. Unstarted citation rows carry `code:canceled`; original retained replay never makes source verification complete. Checks canceled during source reading do not record observations. Cancellation during recording may leave committed observations, counted in `recordedItems`. A peer revision change skips that item's observation and makes the receipt incomplete (`skippedItems`); unknown or malformed foreign evidence is preserved and counted in `foreignItems`. `receipt.verification.refusal` supplies a typed reason and remedy for canceled or skipped work. Re-read and retry skipped/foreign items after inspecting their owner/schema.

The shared strict SDK/CLI boundary rejects unknown options, sparse arrays, duplicate adapter providers, non-finite numbers and out-of-domain bounds before source reads. Explicit scopes and citation checks are capped at 10,000; adapters at 64; retained snapshots at 64 MiB per invocation. Sources default to 1 MiB and 5 seconds each; `--max-bytes`/`maxBytes` allow 1–16,777,216 bytes and `--timeout-ms`/`timeoutMs` allow 1–60,000 milliseconds. Budgets allow 1–1,000,000 estimated tokens. Split oversized checks into batches; increase per-source bounds only for authorized sources.

```ts
import { check } from 'pm-evidence';
import type { VerificationReceipt } from 'pm-evidence';

const controller = new AbortController();
const result = await check(['decision-id'], {
  workspace: '.agents/pm', root: '.', record: false,
  budget: 800, signal: controller.signal,
});
const reads: VerificationReceipt | undefined = result.receipt.verification;
console.log(reads?.sourceReads, result.receipt.complete);
```

See [the runnable example](examples/coalesced.ts). Coalescing applies to existing `check` and `affected` APIs and commands; cite, retained replay and review contracts remain available.

Citation contracts have one runtime definition in `src/citation-schema.ts`. The SDK exports `citationSchema`, `selectorSchema`, `ancestrySchema` and the typed `parseCitation` refusal wrapper; public citation/selector types are inferred from these definitions. `cite`, source selection, ancestry production, re-anchoring and verification reuse them. Headings and ancestry retain literal tabs, CRLF-derived text, combining marks, confusables and markup spelling; validation does not trim or normalize source data. Source-derived text uses source-size bounds instead of identifier-size bounds, including long heading ancestry and JSON pointers.

Malformed citations produce individual `code:schema` rows with a one-based `citationIndex` and remedy. `receipt.verification.invalidCitations` counts them when present. Valid siblings still resolve; recording refuses while the complete resulting state is invalid, preserving all existing data under the same SDK revision fence. Duplicate identities are reported at the duplicate entry. `affected` also reports malformed entries when a changed-source filter cannot safely classify them. Only an unsupported or malformed outer evidence envelope counts as a foreign item. A malformed entry never hides the rest of its item.

`affected` rechecks evidence and includes changed or unresolved evidence; it never invalidates Decisions. Repeat `--changed` to restrict relative source identities. Unknown sources or traversal bounds make its completeness receipt false. Output omission counts cover enumerated rows only; undiscovered graph nodes have unknown counts. The default depth is 2. A receipt always states returned and omitted rows; do not treat a budget-limited result as exhaustive.

Built-in file and JSON sources share one lexical root-relative identity: leading/internal `./`, repeated slashes, confined `..` segments and trailing slashes normalize before citation writes, changed-source comparisons and snapshot-cache lookups. Legacy stored spellings are compared through that same function without rewriting their citation records. Invalid operands return a typed refusal with a remedy; malformed stored citations remain explicit unresolved rows. Absolute paths, escaping parents and outside-root symlinks still refuse. Inside-root symlinks remain readable under their lexical identity; a symlink alias and its target are distinct identities. Custom providers retain their existing identifier rules (including distinct repeated separators), and `scope.changed` preserves the supplied filter operands.

The canonical root identity `.` remains available to trusted adapters, including overrides of built-in providers. The stock filesystem reader still requires a regular file and refuses directories.

Review dispositions are `still-valid`, `re-anchored`, `superseded`, `invalid`. The reason is required. Re-anchoring follows the unique exact current fragment and adds a separate citation; the original stays intact. To repair an ambiguous anchor, pass an explicit replacement `--lines`, `--heading` or `--pointer` selector with the re-anchored disposition. `--expected-revision` can require the evidence revision returned by show. Distinct reviewers cannot overwrite each other's observations; identical retries deduplicate. Other dispositions record the review without silently rewriting evidence.

## Criterion-bound source support

Use `pm evidence criteria item-id --json` to discover exact criterion text and
revision, then `pm evidence bind` to attach an existing citation to that pair.
Run `criteria` again after editing a source or a criterion. With no IDs it reads
the certified complete tracker. Both TOON and JSON use the existing token budget
and explicit omission receipts. The command is always read-only.

`criterionFacts(ids, options)` is the typed adapter for pm-lint's declared witness
validation and pm-context's criterion evidence packing. Its rows join item,
criterion, current revision, bound revision and citation identity with independent
resolution/freshness facts. Consumers retain their own validation and packing
engines; the adapter does not run tests, rank evidence or declare acceptance.
`bindCriterion({item,citation,criterion:{text,revision}}, options)` persists through
the same registered evidence field and fenced SDK item mutation as citations.

| `support` | Meaning |
| --- | --- |
| `current-source` | This exact criterion generation has a uniquely resolved, byte-current fragment |
| `lost-source` | Its bound fragment changed, disappeared or cannot resolve unambiguously |
| `criterion-changed` | The bound criterion generation was edited, removed or replaced |
| `ambiguous-criterion` | Identical criterion text occurs more than once |
| `unbound` | The current criterion generation has no citation binding |
| `unknown` | Malformed/foreign records, unverifiable history or a concurrent tracker edit prevent a fact |

Every row has `truthAssessed:false`. A resolving citation is never proof that the
criterion is true. Multiple citations stay separate rows: one current citation
does not conceal another lost citation. Old generations remain visible alongside
unbound replacement criteria. Re-anchored citations need explicit new bindings;
review dispositions do not silently refresh a binding.

Criterion boundaries and whitespace semantics come from SDK
`splitAcceptanceCriteria`. Revisions derive from verified SDK history replay,
not item ordinals or content hashes alone. A unique unchanged criterion retains
its generation across reordering, unrelated criterion edits and ordinary item
updates. Removing and restoring its text produces a new generation; duplicate
text cannot be bound. Criterion edits race safely with binding: every retry reads
the current native item and history. Under the SDK item lease, the writer compares
the exact prior evidence envelope (including absence) and revalidates the criterion
generation before publishing. Timestamps are never revisions. Already-present
bindings are checked against current state too. Read-only facts recheck both the
exact envelope and criterion generations, including edit-and-restore cycles.

`criterionBindingSchema`, `criterionRefSchema`, and `criterionFactSchema` are
exported runtime schemas with inferred public types. Citation bindings are
additive optional metadata, so existing citations remain readable. A bad citation
produces its own `citationIndex` and typed remedy while valid siblings continue;
foreign envelopes are preserved. `EvidenceError.code` and `.remedy` also describe
invalid requests, stale revisions and budget refusals. Bounds are 64 bindings per
citation, 10,000 items/citations/fact rows/history entries per item, and 65,536
characters per criterion. Split larger checks into explicit batches.

The adapter accepts the shared source options and `budget`; `record:true`,
`revision:'cited'` and `diff:true` refuse because facts describe current sources.
There is no binding import/export/sync engine or frozen recovery plan. Durable
state stays in native SDK items; the producer schemas govern JSON round trips.
Local verified history is required for generation identity. The existing
backend-aware mutation follow-up also covers remote history transport.

See [the runnable criterion example](examples/criteria.ts). A public pm-changelog
snapshot containing 202 items supplied 20 genuine criterion bindings. Verification
enumerated 85 criterion rows with one source read; an adapter-supplied edit to one
fragment left **19 current and 1 lost**. All **415 read-only snapshot files** were
byte-identical afterward. The 800-token response used **754 estimated tokens**,
returned 6 rows and disclosed 79 omissions. See [the measurement](docs/real-data.md).

`affected` validates changed operands before reading tracker state or sources. With a
custom adapter configured, operands must satisfy the custom identity rules; an
operand such as `nested/../doc.txt` refuses before any source read. A relative
guarded drive suffix such as `./C:x` is accepted only for custom providers and
appears in `scope.customOnlyChanged`, so it cannot silently stand in for a
built-in file path. Without custom adapters, built-in path rules apply;
`nested/../doc.txt` is allowed and appears in `scope.builtinOnlyChanged` because it
cannot select custom-provider citations. These restrictions are the same for
empty and mixed-provider trackers, in every citation order, and are visible in
both JSON and TOON. Persisted citation descriptors and IDs are preserved.

## SDK API

`resolveFragmentText(sourceText, citation.descriptor)` uses the exact check
resolver without I/O or tracker writes. Supply an authorized immutable snapshot
and a valid descriptor. It accepts up to 16,777,216 UTF-16 code units and
returns the raw source span for JSON values. Invalid or unresolved requests
throw `EvidenceError` with a remedy. Use `replay` for retained originals.

```ts
import { cite, check, affected, review, show, replay } from 'pm-evidence';
import type { SourceAdapter } from 'pm-evidence';

const options = { workspace: '.agents/pm', root: '.', author: 'handoff-agent' };
const receipt = await cite('decision-id', 'docs/policy.md', {
  ...options, selector: { kind: 'heading', heading: 'Policy', paragraph: 1 }, retain: true,
});
const status = await check(['decision-id'], { ...options, budget: 800, record: false });
const impact = await affected({ ...options, changed: ['docs/policy.md'], depth: 2 });
const metadata = await show('decision-id', options);
await review('decision-id', {
  ...options, citation: receipt.citation, disposition: 'still-valid',
  reason: 'The changed paragraph still supports this decision', expectedRevision: metadata.revision,
});
```

`SourceAdapter` is `{ provider: string; read(source, {root,maxBytes,signal}): Promise<{text,revision}> }`. Revision must equal the SHA-256 UTF-8 content digest. Pass adapters via `options.adapters`; `fileAdapter` and `jsonAdapter` are exported defaults. Source identity stays relative to the caller root. Adapters are trusted caller-owned readers; no network adapter is included.

`check` accepts `diff`, `budget`, `record` and `revision:'cited'|'current'`. Historical replay requires retained bytes and can resolve while freshness is changed. `replay(citation)` returns the verified retained original; it refuses missing or corrupted bytes. Full durable citations remain in the registered SDK field on the native item, while show provides compact metadata. Options expose `maxBytes`, `timeoutMs`, cancellation `signal` and an optional native `client`. Inside an evidence mutation, SDK history reads and `verifyHistoryEntries` verify the authoritative history chain against the locked current document, even after the SDK event cache has been primed. Corrupt history refuses the mutation. SDK `mutateItem` owns the item lease, persistence fence, native normalization, history and rollback; SDK linked-artifact helpers merge source links. Comments and evidence are published together without replacing relationships or other native fields. There are no package transaction IDs or frozen journal plans to replay; retries inspect current evidence under an exact-state precondition. Remote backend mutation conformance awaits a backend-aware SDK transaction contract. See the sections above for selectors, storage, limits and privacy.

## Real-data proof

A copied public pm-changelog tracker at `600d9ffb564205d37262dd450c8a32b890017912` supplied 20 existing items and 20 genuine README/docs fragments across 10 documents. The scratch project had no git repository; evidence operations ran with no git executable. After insertion, an internal edit, paragraph movement, anchor duplication and document deletion: **15 resolved/current, 1 resolved/changed, 2 ambiguous/unknown, 2 missing/unknown**. The full check cost **2,619 estimated tokens**, versus **17,174** for complete cited documents (68,694 reachable bytes). These are UTF-8 bytes/4 estimates, not a tokenizer or a measured model saving. The 800-token check used 720, returning 5 and explicitly omitting 15.

There were 20 cite calls, 3 check calls, 1 affected call, 1 corpus discovery and 100 source reads across the entire evaluation, including the baseline and bounded rerun. Affected returned five review candidates and declared incomplete source evidence. A duplicated exact anchor and a paragraph moved without its saved context were ambiguous; neither was silently rebound. The temporary copy was deleted. See [the proof details](docs/real-data.md) and `node test/real-data.acceptance.ts <public-checkout>` to reproduce against that checkout's origin/main.

## Without git

Cite, check, affected, review, show, retained replay, bundle consent/export/inspect/import and all SDK APIs work in ordinary initialized trackers without git. No evidence command invokes git. The development identity audit, optional public-data evaluation and older Git-based revert harnesses require git; none is part of evidence command execution. The canonical path proof (`node test/source-paths-revert.acceptance.ts`) uses immutable, hash-checked function fixtures and runs its builds and tests in a Git-free disposable copy.

## Exit codes and development

Exit 0 means the requested operation completed; individual changed, ambiguous or missing citations are data in the status report. Exit 2 is a typed input, source, schema, budget or SDK refusal with a remedy. Exit 3 is a review/revision conflict. A partial report still exits 0 and explicitly marks omissions/incompleteness.

`npm run release:check` and `bun run release:check` enforce identity/privacy, TypeScript, ESLint, zero duplication, complete docstrings, 100% statement/branch/function/line coverage across src, index, scripts and lint config, production audit, package allowlist, generated changelog, attested-release workflow and packed consumer acceptance. Tests use real SDK temp trackers and real filesystem races, without SDK mocks. Synthetic fixtures remain in the repository; public-data copies and tarballs do not.

### Complete records remain readable

Every citation, review, retained-byte upgrade and recorded check validates the complete resulting record through the exported `validateRecord` before the conditional SDK commit. For example, adding review 10,001 to a citation with 10,000 reviews returns a typed `RecordValidationError` (`code: schema`, `limit: "10000"`, `observed: 10001`) with a remedy and writes nothing. `show` and per-citation verification use the same validator. Malformed siblings remain individually visible; recording waits until the complete state is valid. See [the write-path and schema-limit audit](docs/record-validation.md).

Every workflow job granted write permissions, including CodeQL, Dependabot and
reusable workflow calls, requires the exact repository `unbraind/pm-evidence`.

## Portable bundle details

Repeat `--citation` to select up to 128 artifacts. Export creates a new mode-0600 JSON file exclusively and returns a compact receipt in host TOON or JSON; it refuses to overwrite an existing file. Complete bundles are capped at 4 MiB of compact JSON. The hashed policy explicitly omits unselected citations, whole source files, native fields and relationships, reviews, criterion bindings and last checks. Descriptors include the selected passage's anchor/context; inspect the intended sharing scope before granting consent. Source identities remain relative to the original caller-selected source root.

The whole bundle validates before inspection output or import writes. `bundle-inspect` returns metadata and bounded omission receipts; it never prints retained source text. Preview and apply use the same planner. Each import updates one existing item atomically, preserving its native fields and relationships and adding source links through SDK deduplication. Invalid incoming entries refuse the complete bundle. A foreign or malformed target evidence field returns `skipped` with a remedy, preserving it. An unrelated malformed source citation does not prevent exporting a valid selected sibling.

The target revision fingerprints verified native history, including edit/restore cycles. After any native edit or successful import, read `bundle-target` again before authorizing a retry; stale authorization refuses even when the desired bytes are already present. With fresh authorization, replaying an older bundle adds only absent artifacts and preserves native reviews, consent and bindings. Conflicting retained bytes or original identity refuse before writes. Imports preserve original provenance in `origin`, bind ownership to the recipient and start with onward sharing revoked. There is no content-only idempotency journal or frozen recovery plan.

Revoke future sharing with `bundle-consent ... --consent revoked` using a fresh revision. Exports check live consent under the same native lease as the snapshot read. Revocation prevents later exports; it cannot recall copies already shared. Bundle hashes establish integrity, not sender authenticity. Target authorization is the caller's explicit decision, not an access-control bypass; native SDK permissions still apply.

SDK consumers can use `bundleTarget`, `setBundleConsent`, `exportBundle`, `validateBundle`, `inspectBundle` and `importBundle`, with runtime-derived `CitationBundle`, `BundleConsent`, `BundleAuthorization` and `BundleImportReceipt` types. Read an imported citation through the native SDK and call `replay(citation)` to recover the exact fragment without original source files. No source lookup occurs during replay. See the [SDK example](examples/bundles.ts) and [public-tracker measurements](docs/portable-bundles.md).
