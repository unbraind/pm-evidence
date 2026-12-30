import { createPmCliExpectedError, EXIT_CODE, isPmCliExpectedError } from '@unbrained/pm-cli/sdk';
import { defineCommand } from '@unbrained/pm-cli/sdk/authoring';
import { affected, check, cite, review, show } from './evidence.js';
import { bindCriterion, criterionFacts } from './criteria.js';
import { EvidenceError, requireInput } from './core.js';
import { FIELDS } from './store.js';
import { runBundleCommand } from './bundle-commands.js';
/** Validate one text flag without coercing missing or multiple operands. */
function text(value) { requireInput(typeof value === 'string', 'Required text operand is missing'); return value; }
/** Convert an exclusive native selector into its typed SDK representation. */
export function selector(options) {
    requireInput(['lines', 'heading', 'pointer'].filter(key => options[key] !== undefined).length === 1, 'Choose exactly one selector');
    if (options.pointer !== undefined)
        return { kind: 'pointer', pointer: text(options.pointer) };
    if (options.heading !== undefined)
        return { kind: 'heading', heading: text(options.heading), paragraph: 1 };
    const match = /^(\d+)-(\d+)$/.exec(text(options.lines));
    requireInput(match !== null, 'Lines require the a-b format');
    return { kind: 'lines', start: Number(match[1]), end: Number(match[2]) };
}
/** Dispatch through the same public API and let the host render TOON or JSON. */
export async function runCommand(command, ctx) {
    try {
        if (command.startsWith('bundle-'))
            return await runBundleCommand(command, ctx);
        const options = ctx.options;
        const base = { workspace: ctx.pm_root, author: ctx.global.author, client: ctx.sdk?.client, root: options.root === undefined ? '.' : text(options.root) };
        const bounded = { ...base, budget: options.budget === undefined ? undefined : Number(options.budget), diff: options.diff === true, maxBytes: options.maxBytes === undefined ? undefined : Number(options.maxBytes), timeoutMs: options.timeoutMs === undefined ? undefined : Number(options.timeoutMs) };
        if (command === 'bind')
            return await bindCriterion({ item: text(ctx.args[0]), citation: text(options.citation), criterion: { text: text(options.criterion), revision: text(options.criterionRevision) } }, base);
        if (command === 'criteria')
            return await criterionFacts(ctx.args.map(text), bounded);
        if (command === 'cite')
            return await cite(text(ctx.args[0]), text(ctx.args[1]), { ...base, selector: selector(options), retain: options.retain === true });
        if (command === 'check' || command === 'affected') {
            const controller = new AbortController();
            /** Convert process cancellation into a receipt while the active verification unwinds. */
            const cancel = () => controller.abort();
            process.once('SIGINT', cancel);
            process.once('SIGTERM', cancel);
            try {
                if (command === 'check')
                    return await check(ctx.args.map(text), { ...bounded, record: options.readOnly !== true, signal: controller.signal });
                return await affected({ ...bounded, signal: controller.signal, changed: options.changed === undefined ? undefined : (Array.isArray(options.changed) ? options.changed : [options.changed]).map(text), depth: options.depth === undefined ? undefined : Number(options.depth) });
            }
            finally {
                process.removeListener('SIGINT', cancel);
                process.removeListener('SIGTERM', cancel);
            }
        }
        if (command === 'review')
            return await review(text(ctx.args[0]), { ...base, citation: text(options.citation), disposition: text(options.disposition), reason: text(options.reason), selector: ['lines', 'heading', 'pointer'].some(key => options[key] !== undefined) ? selector(options) : undefined, expectedRevision: options.expectedRevision === undefined ? undefined : Number(options.expectedRevision) });
        if (command === 'show')
            return await show(text(ctx.args[0]), base);
        throw new EvidenceError('invalid', 'Unknown evidence command', 'Run pm evidence --help');
    }
    catch (error) {
        const native = error instanceof EvidenceError ? error.cause : error;
        const refusal = isPmCliExpectedError(native) && native.exitCode === EXIT_CODE.NOT_FOUND
            ? new EvidenceError('missing', native.context.code === 'item_deleted' ? 'Item was deleted' : 'Item was not found', 'Run pm list or pm search in this tracker and retry with an existing item ID')
            : error instanceof EvidenceError ? error : new EvidenceError('sdk', 'Evidence operation failed', 'Check tracker health, source access and SDK schema');
        throw createPmCliExpectedError(`evidence ${refusal.code}: ${refusal.message}. Remedy: ${refusal.remedy}`, { exitCode: refusal.code === 'conflict' ? 3 : 2 });
    }
}
/** What each option means. A name that ends in "?" in the list of a command marks an option that it can go without. */
const OPTIONS = {
    root: 'Folder that the source paths start from, default the current one',
    lines: 'Lines of the source as first-last, for example 3-5; choose one of --lines, --heading and --pointer',
    heading: 'Heading in a Markdown source; cites the first paragraph below it',
    pointer: 'JSON pointer into a JSON source, for example /policy/name',
    budget: 'Most tokens of the answer, default 800',
    'max-bytes': 'Largest source file to read in bytes, default 1048576',
    'timeout-ms': 'Longest time to read one source in milliseconds, default 5000',
    changed: 'Path that has changed',
    depth: 'How many relations to follow from an item, 0 to 16, default 2',
    citation: 'Id of a citation; pm evidence show lists them',
    disposition: 'still-valid, re-anchored, superseded or invalid',
    reason: 'Why, in up to 1000 characters',
    'expected-revision': 'Revision from your last read; a newer one refuses the write',
    criterion: 'Exact text of the acceptance criterion',
    'criterion-revision': 'Revision of the criterion; pm evidence criteria shows it',
    consent: 'granted or revoked',
    out: 'New JSON file to write; an existing one is refused',
    item: 'Id of the item that the bundle is for',
};
/** What each switch does. */
const SWITCHES = {
    retain: 'Keep the cited text itself, so that a later check can show what changed',
    diff: 'Show the changed parts of the cited text',
    'read-only': 'Do not record the result on the item',
    authorize: 'Confirm that this item may receive the bundle',
    preview: 'Show what would be written, and write nothing',
};
/** What each argument means. */
const ARGUMENTS = {
    item: 'Id of the item that holds the evidence',
    items: 'Ids of items; without any, every item with evidence',
    source: 'Path of the source file, below --root',
    bundle: 'JSON file that pm evidence bundle-export wrote',
};
/** Register thin commands and their package-owned schema field in the native host. */
export function register(api) {
    api.registerItemFields(FIELDS);
    const definitions = [
        ['cite', ['item', 'source'], ['root?', 'lines?', 'heading?', 'pointer?'], ['retain'], 'Record an exact source fragment', 'pm evidence cite decision-id README.md --lines 3-5'],
        ['check', ['items'], ['root?', 'budget?', 'max-bytes?', 'timeout-ms?'], ['diff', 'read-only'], 'Verify citations with one snapshot per source and read counts', 'pm evidence check decision-id --budget 800 --read-only'],
        ['affected', [], ['root?', 'budget?', 'changed?', 'depth?', 'max-bytes?', 'timeout-ms?'], [], 'List context requiring explicit evidence review', 'pm evidence affected --changed README.md --depth 2'],
        ['review', ['item'], ['root?', 'citation', 'disposition', 'reason', 'expected-revision?', 'lines?', 'heading?', 'pointer?'], [], 'Record an idempotent fenced review observation', 'pm evidence review decision-id --citation ev-id --disposition still-valid --reason "Reviewed"'],
        ['show', ['item'], [], [], 'Show citations and their last checks', 'pm evidence show decision-id'],
        ['bind', ['item'], ['citation', 'criterion', 'criterion-revision'], [], 'Bind a citation to an exact current criterion revision', 'pm evidence bind decision-id --citation ev-id --criterion "Expected outcome" --criterion-revision sha256'],
        ['criteria', ['items'], ['root?', 'budget?', 'max-bytes?', 'timeout-ms?'], [], 'Read criterion revision and source support facts without asserting truth', 'pm evidence criteria decision-id --root . --budget 800'],
        ['bundle-target', ['item'], [], [], 'Read the native revision for explicit bundle authorization', 'pm evidence bundle-target decision-id'],
        ['bundle-consent', ['item'], ['citation', 'expected-revision', 'consent'], [], 'Grant or revoke sharing permission for selected retained citations', 'pm evidence bundle-consent decision-id --citation ev-id --expected-revision sha256 --consent granted'],
        ['bundle-export', ['item'], ['citation', 'out'], [], 'Export only explicitly selected retained citations to a new JSON file', 'pm evidence bundle-export decision-id --citation ev-id --out selected.json'],
        ['bundle-import', ['bundle'], ['item', 'expected-revision'], ['authorize', 'preview'], 'Validate and atomically import artifacts into an authorized current item', 'pm evidence bundle-import selected.json --item decision-id --expected-revision sha256 --authorize'],
        ['bundle-inspect', ['bundle'], ['item', 'expected-revision', 'budget?'], ['authorize'], 'Validate the whole bundle and inspect compact metadata for an authorized target', 'pm evidence bundle-inspect selected.json --item decision-id --expected-revision sha256 --authorize'],
    ];
    for (const [name, args, strings, booleans, description, example] of definitions) {
        const flags = [...strings.map(entry => {
                const flag = entry.replace('?', ''), repeatable = flag === 'changed' || (flag === 'citation' && ['bundle-consent', 'bundle-export'].includes(name));
                return { long: `--${flag}`, description: repeatable ? `${OPTIONS[flag]}; can be repeated` : OPTIONS[flag], value_type: 'string', value_name: flag, repeatable, required: flag === entry };
            }), ...booleans.map(flag => ({ long: `--${flag}`, description: SWITCHES[flag], value_type: 'boolean' }))];
        api.registerCommand(defineCommand({ name: `evidence ${name}`, description, intent: 'Project management = context management: evidence freshness for agents', arguments: args.map(arg => ({ name: arg, description: ARGUMENTS[arg], required: !['check', 'criteria'].includes(name), variadic: ['check', 'criteria'].includes(name) })), flags, examples: [example], run: ctx => runCommand(name, ctx) }));
    }
}
//# sourceMappingURL=commands.js.map