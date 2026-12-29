#!/usr/bin/env node
/**
 * Judges the code under the roots of `architecture.yaml` against the rules
 * written there, and prints every finding with how to fix it. It also
 * compares `docs/ARCHITECTURE-RULES.md` with what the blueprint renders;
 * `--write` rewrites the page. The backend's script has the same shape
 * (`../salmon-wallet-backend/scripts/check-architecture.mjs`); keep the two
 * close so one person can maintain both.
 *
 * To fix a finding: change the code the way its second line says. Each rule
 * keeps a list of the places that break it today. A list only shrinks: a new
 * entry is a new violation and needs the owner's agreement, and an entry that
 * no longer applies fails here until it is deleted. A rule may also keep an
 * `allowed` list, for what stays by design: each entry carries its reason,
 * and adding one, or moving an exception there, is the owner's decision too.
 *
 * Imports are read from one TypeScript parse of each file (no type checker),
 * so comments never count; each specifier resolves to a repository file
 * through the blueprint's `resolve` table. Only the `powerupIds` finder loads
 * the type checker (about 2 s), and `--no-types` skips it for the commit hook.
 *
 * The `twoWayPairs` finder honours an `allowed` pair only while one of its two
 * directions is type-only, so the pair is one-way once types are erased; when
 * both directions import a value, each value import of the direction that has
 * fewer is a finding. An `exceptions` pair stays silent whatever it imports. It sees
 * direct pairs only (a ring of three areas passes) and only the areas its rule
 * names (`shared-pairs` has a test that every shared folder area is named).
 *
 * ponytail: a `text` rule judges a whole file, so a file with one wrapped
 * call and one bare call passes. Judge each call site if that ever hides a
 * real one.
 *
 * Usage: node scripts/check-architecture.mjs [--no-types | --write | --grown-since <file>]
 *
 * `--grown-since <file>` compares the blueprint with an earlier copy and
 * fails when a list of exemptions has an entry the copy lacks, a rule, root or
 * extension is removed, an area the copy has moves or gains filesOnly, the
 * `resolve` block changes (what an import points at), or a rule the copy has
 * judges differently (any field but its prose, examples and
 * the lists above). Adding a rule, area, root or extension passes.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { load } from 'js-yaml';
import ts from 'typescript';

export const finding = (id, field, what, fix) => `${id} ${field}: ${what}\n  ${fix}`;
export const isMapping = (value) =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);
export const isText = (value) => typeof value === 'string';

export const readYaml = (root, file) => {
  try {
    return { data: load(readFileSync(path.join(root, file), 'utf8')) };
  } catch (error) {
    return { error: error.message.split('\n')[0] };
  }
};

/** `rendered` maps a repository-relative file to the text it must hold. */
export const generatedFindings = (root, rendered, command, source) => {
  const regenerate = `Run ${command} and commit the result.`;
  const errors = [];
  for (const [file, text] of rendered) {
    const full = path.join(root, file);
    if (!existsSync(full)) errors.push(`generated: ${file} is missing.\n  ${regenerate}`);
    else if (readFileSync(full, 'utf8') !== text)
      errors.push(
        `generated: ${file} differs from what ${source}.\n  ${regenerate} Never edit a generated page by hand.`
      );
  }
  return errors;
};

const BLUEPRINT_FILE = 'architecture.yaml';
// The pnpm workspaces live one folder below these (pnpm-workspace.yaml).
const WORKSPACE_PARENTS = ['apps', 'packages'];
const isWorkspaceChild = (rel) =>
  WORKSPACE_PARENTS.includes(path.posix.dirname(path.posix.dirname(rel)));
const bad = (field, what, fix) => finding(BLUEPRINT_FILE, field, what, fix);
const isTextList = (value) => Array.isArray(value) && value.every(isText);
const inside = (file, folder) => file === folder || file.startsWith(`${folder}/`);
const oneLine = (value) => isText(value) && !/[\r\n]/.test(value);
const once = (items) => new Set(items).size === items.length;
const LINE_BREAK = ['holds a line break.', 'Write it on one line: the page renders it on one.'];
/** A repository-relative path written one way only: `src/routes`, never `./src/routes/`. */
const isCleanPath = (value) =>
  oneLine(value) &&
  !value.startsWith('/') &&
  !value.endsWith('/') &&
  !value.split('/').includes('..') &&
  path.posix.normalize(value) === value;
const cleanPathFinding = (field, value) =>
  bad(
    field,
    `${JSON.stringify(value)} is not a clean relative path.`,
    'Write it from the repository root, with no leading / or ./, no .., no // and no trailing /.'
  );
const isFolder = (root, rel) =>
  Boolean(statSync(path.join(root, rel), { throwIfNoEntry: false })?.isDirectory());
const isFile = (root, rel) =>
  Boolean(statSync(path.join(root, rel), { throwIfNoEntry: false })?.isFile());

/** A mapping that lacks a required key or has a key the format does not have. */
const keyFindings = (value, field, required, optional = [], keyField = () => field) => {
  if (!isMapping(value))
    return [bad(field, `is not a mapping of ${required.join(', ')}.`, 'Write it as a mapping.')];
  return [
    ...required
      .filter((key) => !(key in value))
      .map((key) => bad(keyField(key), `the key ${key} is missing.`, `Add ${key}.`)),
    ...Object.keys(value)
      .filter((key) => !required.includes(key) && !optional.includes(key))
      .map((key) =>
        bad(
          keyField(key),
          `the key ${key} is not part of the format.`,
          `Remove ${key}, or fix its spelling.`
        )
      ),
  ];
};

/** A list of `{ entry, why }`, each one line of text and not empty. */
const isReasonList = (list) =>
  Array.isArray(list) &&
  list.every(
    (item) =>
      isMapping(item) &&
      Object.keys(item).sort().join() === 'entry,why' &&
      [item.entry, item.why].every((text) => oneLine(text) && text.trim())
  );
const REASON_LIST = [
  'is not a list of { entry, why }, each one line of text and not empty.',
  'Write each as one.',
];

/**
 * `allowed`: what a rule's finder reports and the owner accepts for good, each
 * with its reason. Checked both ways like `exceptions`, never counted as left
 * to fix.
 */
const allowedShape = ({ allowed, exceptions }, field) => {
  if (!isReasonList(allowed)) return [bad(field, ...REASON_LIST)];
  const entries = allowed.map((item) => item.entry);
  const listed = isTextList(exceptions) ? exceptions : [];
  if (new Set([...entries, ...listed]).size !== entries.length + new Set(listed).size)
    return [
      bad(field, 'repeats an entry, here or in exceptions.', 'Write each entry in one list, once.'),
    ];
  return [];
};

/** Custom `skip`: files the finder does not judge, each with its reason. */
const skipShape = (skip, field) => {
  if (!isReasonList(skip)) return [bad(field, ...REASON_LIST)];
  const entries = skip.map((item) => item.entry);
  if (!once(entries)) return [bad(field, 'repeats an entry.', 'Write each entry once.')];
  return entries
    .filter((entry) => !isCleanPath(entry))
    .map((entry) => cleanPathFinding(field, entry));
};

const TOP_KEYS = ['version', 'files', 'resolve', 'areas', 'outside', 'rules'];
const COMMON_KEYS = ['id', 'kind', 'label', 'statement', 'fix', 'exceptionsNote', 'exceptions'];
/** Per kind: the keys it adds that are required, then those that are optional. */
const KIND_KEYS = {
  imports: [[], ['flow', 'bans', 'entries', 'within', 'except', 'valuesFree', 'trace']],
  text: [['match'], ['unless', 'within', 'except']],
  custom: [['finder'], ['areas', 'skip']],
  names: [[], ['endings', 'every', 'free', 'styles', 'unless']],
};

const ENDING = [
  (value) => oneLine(value) && value.startsWith('.') && !value.includes('/'),
  'is not an ending that starts with . and holds no /.',
  'Write it like .ts or .test.ts.',
];
/** Per list of `files`: the test of one entry, what is wrong, and the fix. */
const ENTRY = {
  roots: [isCleanPath],
  extensions: ENDING,
  'skip.endings': ENDING,
  'skip.folders': [
    (value) => oneLine(value) && !['', '.', '..'].includes(value) && !value.includes('/'),
    'is not a single folder name.',
    'Write one folder name, with no /.',
  ],
};
const entryFindings = (list, key) => {
  const [ok, what, fix] = ENTRY[key];
  return list.flatMap((value, n) => {
    const field = `files.${key}[${n}]`;
    if (ok(value)) return [];
    return [
      what ? bad(field, `${JSON.stringify(value)} ${what}`, fix) : cleanPathFinding(field, value),
    ];
  });
};

const filesShape = (files) => {
  const errors = keyFindings(
    files,
    'files',
    ['roots', 'extensions', 'skip'],
    [],
    (key) => `files.${key}`
  );
  if (!isMapping(files)) return errors;
  for (const key of ['roots', 'extensions']) {
    if (!(key in files)) continue;
    if (!(isTextList(files[key]) && files[key].length))
      errors.push(bad(`files.${key}`, 'is not a non-empty list of text.', 'List at least one.'));
    else errors.push(...entryFindings(files[key], key));
  }
  if (!('skip' in files)) return errors;
  errors.push(
    ...keyFindings(
      files.skip,
      'files.skip',
      ['folders', 'endings'],
      [],
      (key) => `files.skip.${key}`
    )
  );
  for (const key of ['folders', 'endings']) {
    if (!isMapping(files.skip) || !(key in files.skip)) continue;
    if (!isTextList(files.skip[key]))
      errors.push(
        bad(`files.skip.${key}`, 'is not a list of text.', 'Write a list, empty if none.')
      );
    else errors.push(...entryFindings(files.skip[key], `skip.${key}`));
  }
  return errors;
};

/** `resolve`: the folders tried for each package name, and the aliases of each app. */
const resolveShape = (resolve) => {
  const errors = keyFindings(
    resolve,
    'resolve',
    ['packages', 'aliases'],
    [],
    (key) => `resolve.${key}`
  );
  if (errors.length) return errors;
  const { packages, aliases } = resolve;
  if (!isMapping(packages))
    errors.push(
      bad(
        'resolve.packages',
        'is not a mapping of package names to folders.',
        'Write each package name with the folders tried for it, in order.'
      )
    );
  else
    for (const [name, folders] of Object.entries(packages)) {
      const field = `resolve.packages.${name}`;
      if (!(isTextList(folders) && folders.length))
        errors.push(
          bad(field, 'is not a non-empty list of folders.', 'List the folders tried, in order.')
        );
      else
        errors.push(
          ...folders.filter((f) => !isCleanPath(f)).map((f) => cleanPathFinding(field, f))
        );
    }
  if (!Array.isArray(aliases))
    errors.push(
      bad('resolve.aliases', 'is not a list.', 'Write a list of { prefix, in, to }, empty if none.')
    );
  else
    aliases.forEach((alias, n) => {
      const field = `resolve.aliases[${n}]`;
      const found = keyFindings(alias, field, ['prefix', 'in', 'to']);
      if (found.length) return errors.push(...found);
      if (!(oneLine(alias.prefix) && alias.prefix))
        errors.push(
          bad(
            field,
            'has a prefix that is not one line of text.',
            'Write the prefix a specifier starts with, such as @/.'
          )
        );
      for (const key of ['in', 'to'])
        if (!isCleanPath(alias[key])) errors.push(cleanPathFinding(`${field}.${key}`, alias[key]));
    });
  return errors;
};

const areasShape = (areas) => {
  if (!isMapping(areas))
    return [bad('areas', 'is not a mapping of names to areas.', 'Write each area under its name.')];
  const owner = new Map();
  return Object.entries(areas).flatMap(([name, area]) => {
    const field = `areas.${name}`;
    const found = keyFindings(area, field, ['path', 'purpose'], ['filesOnly']);
    if (found.length) return found;
    if (!isText(area.path) || !isText(area.purpose))
      return [bad(field, 'has a path or purpose that is not text.', 'Write both as text.')];
    if ('filesOnly' in area && area.filesOnly !== true)
      return [
        bad(
          `${field}.filesOnly`,
          'is not true.',
          'Write filesOnly: true for an area of the files directly in its folder, or remove it.'
        ),
      ];
    if (!isCleanPath(area.path)) return [cleanPathFinding(`${field}.path`, area.path)];
    if (!oneLine(area.purpose)) return [bad(`${field}.purpose`, ...LINE_BREAK)];
    if (owner.has(area.path))
      return [
        bad(
          field,
          `shares its path with areas.${owner.get(area.path)}.`,
          'Give each area its own folder.'
        ),
      ];
    owner.set(area.path, name);
    return [];
  });
};

const outsideShape = (outside, areas) => {
  if (!Array.isArray(outside))
    return [bad('outside', 'is not a list.', 'Write a list of { path, reason }, empty if none.')];
  const areaPaths = Object.values(areas).map((area) => area?.path);
  const seen = new Set();
  return outside.flatMap((item, n) => {
    const field = `outside[${n}]`;
    const found = keyFindings(item, field, ['path', 'reason']);
    if (found.length) return found;
    if (!isText(item.path) || !isText(item.reason))
      return [bad(field, 'has a path or reason that is not text.', 'Write both as text.')];
    if (!isCleanPath(item.path)) return [cleanPathFinding(`${field}.path`, item.path)];
    if (!oneLine(item.reason)) return [bad(`${field}.reason`, ...LINE_BREAK)];
    if (seen.has(item.path))
      return [bad(field, `lists ${item.path} a second time.`, 'Delete the repeated entry.')];
    seen.add(item.path);
    if (areaPaths.includes(item.path))
      return [bad(field, `${item.path} is an area.`, 'Delete the entry: the area covers it.')];
    return [];
  });
};

const isArea = (areas, name) => isText(name) && Object.hasOwn(areas, name);

/** `within`, `except`, `valuesFree` and custom `areas`: existing areas, each once. */
const areaListShape = (list, field, areas) =>
  isTextList(list) && once(list) && list.every((name) => isArea(areas, name))
    ? []
    : [bad(field, 'is not a list of areas, each once.', 'Use names under areas, each once.')];

const flowShape = (flow, field, areas) => {
  if (!Array.isArray(flow) || !flow.length)
    return [
      bad(field, 'is not a non-empty list.', 'List the areas in the order a request passes.'),
    ];
  const errors = [];
  const seen = new Set();
  for (const name of flow.flatMap((step) => (Array.isArray(step) && step.length ? step : [step]))) {
    if (!isArea(areas, name))
      errors.push(
        bad(field, `names ${JSON.stringify(name)}, which is no area.`, 'Use a name under areas.')
      );
    else if (seen.has(name))
      errors.push(bad(field, `names ${name} twice.`, 'Keep each area in one step.'));
    seen.add(name);
  }
  return errors;
};

const bansShape = (bans, field, areas) => {
  if (!Array.isArray(bans) || !bans.length)
    return [bad(field, 'is not a non-empty list.', 'Write at least one ban, or remove bans.')];
  return bans.flatMap((ban, n) => {
    const at = `${field}[${n}]`;
    const found = keyFindings(ban, at, ['from', 'to']);
    if (found.length) return found;
    if (!isArea(areas, ban.from))
      return [
        bad(
          at,
          `bans from ${JSON.stringify(ban.from)}, which is no area.`,
          'Use a name under areas.'
        ),
      ];
    if (!Array.isArray(ban.to) || !ban.to.length || !ban.to.every((name) => isArea(areas, name)))
      return [bad(at, 'has a to that is not a non-empty list of areas.', 'Use names under areas.')];
    if (ban.to.includes(ban.from))
      return [bad(at, `bans ${ban.from} from importing itself.`, `Remove ${ban.from} from to.`)];
    return [];
  });
};

/** `entries`: per area, the files an import from outside it may reach, relative to its folder. */
const entriesShape = (entries, field, areas) => {
  if (!isMapping(entries) || !Object.keys(entries).length)
    return [
      bad(
        field,
        'is not a mapping of areas to their entry files.',
        'Give each area you name a non-empty list of files, relative to its folder.'
      ),
    ];
  return Object.entries(entries).flatMap(([area, list]) => {
    const at = `${field}.${area}`;
    if (!isArea(areas, area))
      return [bad(at, 'names no area.', 'Use the name of an area, or remove it.')];
    if (!(isTextList(list) && list.length && once(list)))
      return [
        bad(
          at,
          'is not a non-empty list of files, each once.',
          'List the entry files, relative to the area folder.'
        ),
      ];
    return list.filter((file) => !isCleanPath(file)).map((file) => cleanPathFinding(at, file));
  });
};

const patternShape = (item, field) => {
  const found = keyFindings(item, field, ['pattern', 'matches', 'doesNotMatch']);
  if (found.length) return found;
  if (![item.pattern, item.matches, item.doesNotMatch].every(isText))
    return [bad(field, 'has a field that is not text.', 'Quote the pattern and both examples.')];
  if (!item.matches || !item.doesNotMatch)
    return [bad(field, 'has an empty example.', 'Write one text it matches and one it does not.')];
  let expression;
  try {
    expression = new RegExp(item.pattern);
  } catch (error) {
    return [bad(field, `does not compile (${error.message}).`, 'Fix the regular expression.')];
  }
  if (!expression.test(item.matches))
    return [bad(field, 'does not match its matches example.', 'Fix the pattern or the example.')];
  if (expression.test(item.doesNotMatch))
    return [bad(field, 'matches its doesNotMatch example.', 'Fix the pattern or the example.')];
  return [];
};

const patternsShape = (list, field, nonEmpty) => {
  if (!Array.isArray(list) || (nonEmpty && !list.length))
    return [
      bad(
        field,
        nonEmpty ? 'is not a non-empty list.' : 'is not a list.',
        'List patterns, each with pattern, matches and doesNotMatch.'
      ),
    ];
  return list.flatMap((item, n) => patternShape(item, `${field}[${n}]`));
};

const endingsShape = (endings, field, areas) => {
  if (!isMapping(endings) || !Object.keys(endings).length)
    return [
      bad(
        `${field}.endings`,
        'is not a mapping of an area to the ending of its file names.',
        'Give each area you name one ending, as text.'
      ),
    ];
  const errors = [];
  const list = Object.entries(endings);
  for (const [area, ending] of list) {
    const at = `${field}.endings.${area}`;
    if (!isArea(areas, area))
      errors.push(bad(at, 'names no area.', 'Use the name of an area, or remove it.'));
    else if (!(isText(ending) && /^[\w.-]+$/.test(ending)))
      errors.push(
        bad(
          at,
          'is not an ending made of letters, digits, dashes, dots or underscores.',
          'Write it so.'
        )
      );
    else {
      const longer = list.find(
        ([other, text]) => other !== area && isText(text) && text.endsWith(ending)
      );
      if (longer)
        errors.push(
          bad(
            at,
            `is also how the ending of ${longer[0]} ends, so a file of ${longer[0]} would carry both.`,
            'Give each area an ending no other ending ends with.'
          )
        );
    }
  }
  return errors;
};

const stylesShape = (styles, field, areas) => {
  if (!isMapping(styles) || !Object.keys(styles).length)
    return [
      bad(
        field,
        'is not a mapping of areas to the pattern of their file names.',
        'Give each area you name one pattern, with matches and doesNotMatch.'
      ),
    ];
  return Object.entries(styles).flatMap(([area, item]) =>
    isArea(areas, area)
      ? patternShape(item, `${field}.${area}`)
      : [bad(`${field}.${area}`, 'names no area.', 'Use the name of an area, or remove it.')]
  );
};

/**
 * `names`: `endings` gives an area the ending of its files' names, `every`
 * lists the areas where each file carries it, `free` the names that need none.
 * `styles` gives an area the pattern its file names match, and `unless` the
 * file names the rule does not judge.
 *
 * ponytail: an area nested inside another `every` area with a different
 * ending cannot be satisfied and is not refused here; refuse it at load if a
 * repo ever nests areas that way.
 */
const namesShape = (rule, field, areas) => {
  const { endings, every = [], free = [] } = rule;
  if ('endings' in rule) {
    const found = endingsShape(endings, field, areas);
    if (found.length) return found;
  }
  const errors = [];
  if ('styles' in rule) errors.push(...stylesShape(rule.styles, `${field}.styles`, areas));
  const withEnding = isMapping(endings) ? endings : {};
  if (!(isTextList(every) && once(every) && every.every((area) => Object.hasOwn(withEnding, area))))
    errors.push(
      bad(
        `${field}.every`,
        'is not a list of areas that have an ending, each once.',
        'List only areas that endings names, each once.'
      )
    );
  if (!(isTextList(free) && once(free) && free.every((name) => oneLine(name) && name.trim())))
    errors.push(
      bad(
        `${field}.free`,
        'is not a list of file names, each once.',
        'Write each name once, as text.'
      )
    );
  if ('unless' in rule) errors.push(...patternsShape(rule.unless, `${field}.unless`, false));
  return errors;
};

/** `within` and `except` of a rule: existing areas, each once, and no area in both. */
const reachShape = (rule, field, areas) => {
  const errors = [];
  for (const key of ['within', 'except'])
    if (key in rule) errors.push(...areaListShape(rule[key], `${field}.${key}`, areas));
  if (isTextList(rule.within) && isTextList(rule.except))
    if (rule.except.some((area) => rule.within.includes(area)))
      errors.push(
        bad(
          `${field}.except`,
          'names an area within names too.',
          'Name each area in within or in except, not both.'
        )
      );
  return errors;
};

const importsShape = (rule, field, areas) => {
  const errors = [];
  if (!['flow', 'bans', 'entries'].some((key) => key in rule))
    errors.push(
      bad(field, 'has none of flow, bans or entries.', 'Add a flow, a bans list, entries, or more.')
    );
  if ('flow' in rule) errors.push(...flowShape(rule.flow, `${field}.flow`, areas));
  if ('bans' in rule) errors.push(...bansShape(rule.bans, `${field}.bans`, areas));
  if ('entries' in rule) errors.push(...entriesShape(rule.entries, `${field}.entries`, areas));
  errors.push(...reachShape(rule, field, areas));
  if ('valuesFree' in rule) {
    const keys = isMapping(rule.entries) ? Object.keys(rule.entries) : [];
    const found = areaListShape(rule.valuesFree, `${field}.valuesFree`, areas);
    if (found.length) errors.push(...found);
    else if (!rule.valuesFree.every((area) => keys.includes(area)))
      errors.push(
        bad(
          `${field}.valuesFree`,
          'names an area that entries does not.',
          'List only areas that entries names.'
        )
      );
  }
  if ('trace' in rule && rule.trace !== 'values')
    errors.push(
      bad(
        `${field}.trace`,
        `is ${JSON.stringify(rule.trace)}, and values is the one value it takes.`,
        'Write trace: values, or remove it.'
      )
    );
  return errors;
};

const textShape = (rule, field, areas) => {
  const errors = [];
  if ('match' in rule) errors.push(...patternsShape(rule.match, `${field}.match`, true));
  if ('unless' in rule) errors.push(...patternsShape(rule.unless, `${field}.unless`, false));
  errors.push(...reachShape(rule, field, areas));
  return errors;
};

const ruleShape = (rule, n, { ids, labels }, areas) => {
  if (!isMapping(rule))
    return [bad(`rules[${n}]`, 'is not a mapping.', 'Write the rule as a mapping.')];
  const field = isText(rule.id) ? `rules.${rule.id}` : `rules[${n}]`;
  if (isText(rule.id)) {
    if (ids.has(rule.id))
      return [bad(`rules[${n}]`, `repeats the id ${rule.id}.`, 'Give each rule its own id.')];
    ids.add(rule.id);
  }
  if (!isText(rule.kind) || !Object.hasOwn(KIND_KEYS, rule.kind))
    return [bad(field, 'has no known kind.', `Use one of ${Object.keys(KIND_KEYS).join(', ')}.`)];
  const [required, optional] = KIND_KEYS[rule.kind];
  const errors = keyFindings(rule, field, [...COMMON_KEYS, ...required], [...optional, 'allowed']);
  if ('id' in rule && !isText(rule.id))
    errors.push(bad(field, 'has an id that is not text.', 'Write the id as text.'));
  for (const key of ['label', 'statement', 'fix', 'exceptionsNote']) {
    if (!(key in rule)) continue;
    if (!isText(rule[key]))
      errors.push(bad(`${field}.${key}`, 'is not text.', 'Write it as text.'));
    else if (!oneLine(rule[key])) errors.push(bad(`${field}.${key}`, ...LINE_BREAK));
  }
  if (rule.label === '')
    errors.push(bad(`${field}.label`, 'is empty.', 'Write the prefix its findings print.'));
  else if (isText(rule.label) && labels.has(rule.label))
    errors.push(
      bad(`${field}.label`, `repeats the label ${rule.label}.`, 'Give each rule its own label.')
    );
  if (isText(rule.label)) labels.add(rule.label);
  const { exceptions } = rule;
  if ('exceptions' in rule && !(isTextList(exceptions) && once(exceptions)))
    errors.push(
      bad(
        `${field}.exceptions`,
        'is not a list of text with each entry once.',
        'Write each entry once.'
      )
    );
  else if ('exceptions' in rule && !exceptions.every(oneLine))
    errors.push(bad(`${field}.exceptions`, ...LINE_BREAK));
  if ('allowed' in rule) errors.push(...allowedShape(rule, `${field}.allowed`));
  if (rule.kind === 'imports') errors.push(...importsShape(rule, field, areas));
  if (rule.kind === 'text') errors.push(...textShape(rule, field, areas));
  if (rule.kind === 'names') {
    if (!('endings' in rule) && !('styles' in rule))
      errors.push(bad(field, 'has neither endings nor styles.', 'Add endings, styles, or both.'));
    else errors.push(...namesShape(rule, field, areas));
  }
  if (rule.kind === 'custom') {
    if ('finder' in rule && !(isText(rule.finder) && Object.hasOwn(CUSTOM, rule.finder)))
      errors.push(
        bad(
          `${field}.finder`,
          'is not a finder of the script.',
          `Use one of ${Object.keys(CUSTOM).join(', ')}.`
        )
      );
    const count = CUSTOM[rule.finder]?.areaCount;
    if (count && !(Array.isArray(rule.areas) && rule.areas.length === count))
      errors.push(
        bad(
          `${field}.areas`,
          `does not name exactly ${count} area, which the ${rule.finder} finder reads.`,
          'Name the one area whose folders hold the manifests.'
        )
      );
    else if ('areas' in rule) errors.push(...areaListShape(rule.areas, `${field}.areas`, areas));
    if ('skip' in rule) errors.push(...skipShape(rule.skip, `${field}.skip`));
  }
  return errors;
};

/** The validation rows that read only the data, no file system. */
const blueprintShape = (data) => {
  if (!isMapping(data))
    return [bad('file', 'is not a mapping.', `Write the keys ${TOP_KEYS.join(', ')}.`)];
  const errors = keyFindings(data, 'file', TOP_KEYS, [], (key) => key);
  if ('version' in data && data.version !== 1)
    errors.push(
      bad('version', 'is not 1, the only version this check reads.', 'Write version: 1.')
    );
  if ('files' in data) errors.push(...filesShape(data.files));
  if ('resolve' in data) errors.push(...resolveShape(data.resolve));
  if ('areas' in data) errors.push(...areasShape(data.areas));
  const areas = isMapping(data.areas) ? data.areas : {};
  if ('outside' in data) errors.push(...outsideShape(data.outside, areas));
  if (!('rules' in data)) return errors;
  if (!Array.isArray(data.rules) || !data.rules.length)
    return [...errors, bad('rules', 'is not a non-empty list.', 'Write at least one rule.')];
  const seen = { ids: new Set(), labels: new Set() };
  return [...errors, ...data.rules.flatMap((rule, n) => ruleShape(rule, n, seen, areas))];
};

/** Repository-relative paths of every file the rules read, sorted. */
const sourceFiles = (root, { roots, extensions, skip }) => {
  const out = new Set();
  const visit = (rel) => {
    for (const entry of readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const child = `${rel}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!skip.folders.includes(entry.name)) visit(child);
      } else if (
        extensions.some((ending) => entry.name.endsWith(ending)) &&
        !skip.endings.some((ending) => entry.name.endsWith(ending))
      ) {
        out.add(child);
      }
    }
  };
  for (const rel of roots) if (isFolder(root, rel)) visit(rel);
  return [...out].sort();
};

/** The validation rows that read folders and the file scope. */
const blueprintTree = (root, { files, resolve, areas, outside, rules }) => {
  const errors = [];
  const roots = files.roots.filter((rel) => isFolder(root, rel));
  for (const rel of files.roots.filter((r) => !roots.includes(r)))
    errors.push(
      bad('files.roots', `lists ${rel}, which is not a folder.`, 'Fix the path, or remove it.')
    );
  for (const [name, folders] of Object.entries(resolve?.packages ?? {}))
    for (const folder of folders.filter((f) => !isFolder(root, f)))
      errors.push(
        bad(`resolve.packages.${name}`, `${folder} is not a folder.`, 'Fix the path, or remove it.')
      );
  (resolve?.aliases ?? []).forEach((alias, n) => {
    for (const key of ['in', 'to'])
      if (!isFolder(root, alias[key]))
        errors.push(
          bad(
            `resolve.aliases[${n}].${key}`,
            `${alias[key]} is not a folder.`,
            'Fix the path, or remove the alias.'
          )
        );
  });
  const scope = sourceFiles(root, files);
  const inScope = new Set(scope);
  for (const [name, area] of Object.entries(areas)) {
    if (!isFolder(root, area.path))
      errors.push(
        bad(
          `areas.${name}.path`,
          `${area.path} is not a folder.`,
          'Fix the path, or remove the area.'
        )
      );
    else if (!scope.some((file) => holds(area, file)))
      errors.push(
        bad(
          `areas.${name}.path`,
          `${area.path} holds no file the rules read.`,
          'Point it at a folder of code the rules read.'
        )
      );
  }
  // research R2: an area covers a folder under a root only by equalling it or sitting inside it,
  // so an area that equals or holds the root covers nothing and every new folder is seen. A
  // filesOnly area holds no file of its subfolders, so it covers its own folder and none inside.
  const coveredByArea = (folder) =>
    Object.values(areas).some((area) =>
      area.filesOnly ? area.path === folder : inside(area.path, folder)
    );
  for (const [name, area] of Object.entries(areas))
    if (area.filesOnly && isFolder(root, area.path))
      for (const entry of readdirSync(path.join(root, area.path), { withFileTypes: true })) {
        const folder = `${area.path}/${entry.name}`;
        if (
          entry.isDirectory() &&
          !files.skip.folders.includes(entry.name) &&
          !coveredByArea(folder) &&
          !outside.some((item) => item.path === folder)
        )
          errors.push(
            bad(
              `areas.${name}.filesOnly`,
              `${folder} is in no area: ${name} holds only the files directly in ${area.path}.`,
              'Make the folder an area, or list it in outside with the reason it is no area.'
            )
          );
      }
  outside.forEach((item, n) => {
    const field = `outside[${n}]`;
    if (!isFolder(root, item.path))
      errors.push(
        bad(field, `${item.path} is not a folder.`, 'Delete the entry: its folder is gone.')
      );
    else if (!files.roots.includes(path.posix.dirname(item.path)) && !isWorkspaceChild(item.path))
      errors.push(
        bad(
          field,
          `${item.path} is not directly under a root or a workspace folder.`,
          'List only folders directly under a root or a workspace folder.'
        )
      );
    else if (
      !files.roots.includes(path.posix.dirname(item.path)) &&
      files.roots.some((rel) => inside(rel, item.path))
    )
      errors.push(
        bad(field, `${item.path} is or holds a root.`, 'Delete the entry: the root is judged.')
      );
    else if (coveredByArea(item.path))
      errors.push(
        bad(field, `${item.path} is covered by an area.`, 'Delete the entry: the area covers it.')
      );
  });
  for (const rel of roots) {
    for (const entry of readdirSync(path.join(root, rel), { withFileTypes: true })) {
      const folder = `${rel}/${entry.name}`;
      if (
        entry.isDirectory() &&
        !files.skip.folders.includes(entry.name) &&
        !coveredByArea(folder) &&
        !outside.some((item) => item.path === folder)
      )
        errors.push(
          bad(
            'outside',
            `${folder} is in neither areas nor outside.`,
            'Add it to outside with the reason it is no area, or make it an area.'
          )
        );
    }
  }
  // Each top-level folder of a workspace that holds a file the rules would read is a root, sits
  // in one, or is listed in outside, so a new workspace or source folder is never skipped unseen.
  // Files directly in a workspace folder are its configuration and are not judged.
  const listed = new Set(outside.map((item) => item.path));
  const skipped = (entry) => !entry.isDirectory() || files.skip.folders.includes(entry.name);
  for (const parent of WORKSPACE_PARENTS.filter((rel) => isFolder(root, rel)))
    for (const child of readdirSync(path.join(root, parent), { withFileTypes: true })) {
      if (skipped(child)) continue;
      const workspace = `${parent}/${child.name}`;
      const uncovered = readdirSync(path.join(root, workspace), { withFileTypes: true })
        .filter((entry) => !skipped(entry))
        .map((entry) => `${workspace}/${entry.name}`)
        .filter((folder) => !files.roots.some((rel) => inside(folder, rel)) && !listed.has(folder))
        .filter((folder) => sourceFiles(root, { ...files, roots: [folder] }).length);
      if (uncovered.length && !files.roots.some((rel) => inside(rel, workspace)))
        errors.push(
          bad(
            'files.roots',
            `${workspace} holds files the rules read and no root.`,
            'Add its source folder to files.roots, or list its folders in outside with the reason they are not judged.'
          )
        );
      else
        for (const folder of uncovered)
          errors.push(
            bad(
              'outside',
              `${folder} holds files the rules read and is neither a root nor in outside.`,
              'Add it to files.roots, or to outside with the reason it is not judged.'
            )
          );
    }
  for (const rule of rules) {
    for (const [area, list] of Object.entries(rule.entries ?? {}))
      for (const file of list.filter((f) => !inScope.has(`${areas[area].path}/${f}`)))
        errors.push(
          bad(
            `rules.${rule.id}.entries.${area}`,
            `${file} is not a file the rules read in ${area}.`,
            'Fix the path, or remove it.'
          )
        );
    for (const { entry } of rule.skip ?? [])
      if (!inScope.has(entry))
        errors.push(
          bad(
            `rules.${rule.id}.skip`,
            `${entry} is not a file the rules read.`,
            'Fix the path, or delete the entry: its file is gone.'
          )
        );
  }
  return errors;
};

export const loadBlueprint = (root, { tree = true } = {}) => {
  if (!existsSync(path.join(root, BLUEPRINT_FILE)))
    return { errors: [bad('file', 'is missing.', 'Restore it at the repository root.')] };
  const { data, error } = readYaml(root, BLUEPRINT_FILE);
  if (error)
    return { errors: [bad('file', `is not valid YAML (${error}).`, 'Fix its YAML syntax.')] };
  const errors = blueprintShape(data);
  if (!errors.length && tree) errors.push(...blueprintTree(root, data));
  return { blueprint: data, errors };
};

/** The files of the blueprint's `files`, sorted: the scope `check-contracts.mjs` reads too. */
export const sources = (root) => {
  const { blueprint, errors } = loadBlueprint(root, { tree: false });
  if (errors.length) throw new Error(errors.join('\n'));
  return sourceFiles(root, blueprint.files);
};

/** Whether the area holds the file: anywhere under its folder, or directly in it with `filesOnly`. */
const holds = (area, file) =>
  area.filesOnly ? path.posix.dirname(file) === area.path : inside(file, area.path);

/** Every area that holds the file. */
const areasOf = (areas, file) => Object.keys(areas).filter((name) => holds(areas[name], file));

/** The bans the flow implies (a step never imports an earlier step), then the written ones. */
const bansOf = ({ flow = [], bans = [] }) => {
  const steps = flow.map((step) => [step].flat());
  return [
    ...steps.flatMap((step, n) =>
      n ? step.map((from) => ({ from, to: steps.slice(0, n).flat() })) : []
    ),
    ...bans,
  ];
};

/** Whether a text breaks a `text` rule: a match pattern hits and no unless pattern does. */
export const textTest = ({ match, unless = [] }) => {
  const [hits, spares] = [match, unless].map((list) =>
    list.map((item) => new RegExp(item.pattern))
  );
  return (text) => hits.some((re) => re.test(text)) && !spares.some((re) => re.test(text));
};

/**
 * The repository file a specifier names, or null: a relative path from the
 * importer's folder, a package name through `resolve.packages`, or an alias of
 * the importer's app; then the path completed the way TypeScript reads it
 * (as written, with each extension, as a folder's index, and a written `.js`
 * as each extension).
 */
export const resolveModule = (
  root,
  { files, resolve },
  from,
  written,
  fileAt = (rel) => isFile(root, rel)
) => {
  // A bundler suffix (`./x.svg?raw`) names the same file.
  const specifier = written.replace(/[?#].*$/, '');
  const bases = [];
  if (specifier.startsWith('.')) bases.push(path.posix.join(path.posix.dirname(from), specifier));
  else {
    for (const [name, folders] of Object.entries(resolve?.packages ?? {}))
      if (specifier === name || specifier.startsWith(`${name}/`))
        bases.push(
          ...folders.map((folder) => path.posix.join(folder, specifier.slice(name.length)))
        );
    const alias = (resolve?.aliases ?? []).find(
      (item) => inside(from, item.in) && specifier.startsWith(item.prefix)
    );
    if (alias) bases.push(path.posix.join(alias.to, specifier.slice(alias.prefix.length)));
  }
  for (const base of bases) {
    if (base === '..' || base.startsWith('../')) continue;
    const stem = base.endsWith('.js') ? [base.slice(0, -'.js'.length)] : [];
    const found = [
      base,
      ...files.extensions.map((ending) => `${base}${ending}`),
      ...files.extensions.map((ending) => `${base}/index${ending}`),
      ...stem.flatMap((s) => files.extensions.map((ending) => `${s}${ending}`)),
    ].find(fileAt);
    if (found) return found;
  }
  return null;
};

const stringOf = (node) => (node && ts.isStringLiteralLike(node) ? node.text : null);

/** Every import-like statement of a parsed file: `{ line, specifier, typeOnly, names }`. */
const statementsOf = (sourceFile) => {
  const out = [];
  const add = (node, specifier, names) =>
    out.push({
      line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
      specifier,
      typeOnly: names.length > 0 && names.every((item) => item.typeOnly),
      names,
    });
  const visit = (node) => {
    if (ts.isImportDeclaration(node)) {
      const specifier = stringOf(node.moduleSpecifier);
      const clause = node.importClause;
      const typeOnly = Boolean(clause?.isTypeOnly);
      const names = [];
      if (clause?.name) names.push({ name: 'default', typeOnly });
      const bindings = clause?.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings)) names.push({ name: '*', typeOnly });
      if (bindings && ts.isNamedImports(bindings))
        for (const element of bindings.elements)
          names.push({
            name: (element.propertyName ?? element.name).text,
            typeOnly: typeOnly || element.isTypeOnly,
          });
      if (specifier !== null) add(node, specifier, names);
      return;
    }
    if (ts.isExportDeclaration(node)) {
      const specifier = stringOf(node.moduleSpecifier);
      const clause = node.exportClause;
      if (specifier !== null)
        add(
          node,
          specifier,
          !clause || ts.isNamespaceExport(clause)
            ? [{ name: '*', typeOnly: node.isTypeOnly }]
            : clause.elements.map((element) => ({
                name: (element.propertyName ?? element.name).text,
                typeOnly: node.isTypeOnly || element.isTypeOnly,
              }))
        );
      return;
    }
    if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      const specifier = stringOf(node.moduleReference.expression);
      if (specifier !== null) add(node, specifier, [{ name: '*', typeOnly: node.isTypeOnly }]);
      return;
    }
    if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteralLike(node.argument.literal)
    )
      add(node, node.argument.literal.text, [{ name: '*', typeOnly: true }]);
    else if (
      ts.isCallExpression(node) &&
      stringOf(node.arguments[0]) !== null &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) && node.expression.text === 'require'))
    )
      add(node, node.arguments[0].text, [{ name: '*', typeOnly: false }]);
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return out;
};

const bindingNames = (name) =>
  ts.isIdentifier(name)
    ? [name.text]
    : name.elements.flatMap((element) =>
        ts.isOmittedExpression(element) ? [] : bindingNames(element.name)
      );

const hasModifier = (node, kind) =>
  ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === kind);

/**
 * What a file exports, by exported name: `{ value }` for a declaration here
 * (false for a type or interface), `{ local }` for a local name exported, or
 * `{ specifier, name }` for a re-export; plus its local kinds, its imports and
 * its `export *` specifiers.
 */
const exportsOf = (sourceFile) => {
  const kinds = new Map();
  const imports = new Map();
  const exported = new Map();
  const stars = [];
  for (const node of sourceFile.statements) {
    const isExported = hasModifier(node, ts.SyntaxKind.ExportKeyword);
    const isDefault = hasModifier(node, ts.SyntaxKind.DefaultKeyword);
    const declare = (name, value) => {
      kinds.set(name, value);
      if (isExported) exported.set(isDefault ? 'default' : name, { local: name });
    };
    if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node))
      declare(node.name.text, false);
    else if (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) {
      if (node.name) declare(node.name.text, true);
      else if (isExported) exported.set('default', { value: true });
    } else if (ts.isEnumDeclaration(node) || ts.isModuleDeclaration(node)) {
      if (ts.isIdentifier(node.name)) declare(node.name.text, true);
    } else if (ts.isVariableStatement(node)) {
      for (const declaration of node.declarationList.declarations)
        for (const name of bindingNames(declaration.name)) declare(name, true);
    } else if (ts.isExportAssignment(node) && !node.isExportEquals)
      exported.set('default', { value: true });
    else if (ts.isImportDeclaration(node) && node.importClause) {
      const specifier = stringOf(node.moduleSpecifier);
      const clause = node.importClause;
      if (clause.name)
        imports.set(clause.name.text, { specifier, name: 'default', typeOnly: clause.isTypeOnly });
      const bindings = clause.namedBindings;
      if (bindings && ts.isNamespaceImport(bindings))
        imports.set(bindings.name.text, { specifier, name: '*', typeOnly: clause.isTypeOnly });
      if (bindings && ts.isNamedImports(bindings))
        for (const element of bindings.elements)
          imports.set(element.name.text, {
            specifier,
            name: (element.propertyName ?? element.name).text,
            typeOnly: clause.isTypeOnly || element.isTypeOnly,
          });
    } else if (ts.isExportDeclaration(node)) {
      const specifier = stringOf(node.moduleSpecifier);
      const clause = node.exportClause;
      if (!clause) {
        if (specifier !== null) stars.push({ specifier, typeOnly: node.isTypeOnly });
      } else if (ts.isNamespaceExport(clause))
        exported.set(clause.name.text, { specifier, name: '*', typeOnly: node.isTypeOnly });
      else
        for (const element of clause.elements) {
          const inner = (element.propertyName ?? element.name).text;
          const typeOnly = node.isTypeOnly || element.isTypeOnly;
          exported.set(
            element.name.text,
            specifier === null ? { local: inner, typeOnly } : { specifier, name: inner, typeOnly }
          );
        }
    }
  }
  return { kinds, imports, exported, stars };
};

/**
 * Research R1: one parse of every file in scope. `statements` holds each
 * import-like statement with its file, line, specifier, target (or null),
 * type-only flag and names; `declarers(file, name)` follows `export *`,
 * `export { x as y } from` and re-exported imports to the files that declare
 * the value `name`, and gives [] for a type, which carries no behaviour.
 */
export const importModel = (root, blueprint) => {
  const seen = new Map();
  const fileAt = (rel) => {
    if (!seen.has(rel)) seen.set(rel, isFile(root, rel));
    return seen.get(rel);
  };
  const resolve = (from, specifier) =>
    specifier === null ? null : resolveModule(root, blueprint, from, specifier, fileAt);
  const parsed = new Map();
  const parse = (file) => {
    if (!parsed.has(file))
      parsed.set(
        file,
        blueprint.files.extensions.some((ending) => file.endsWith(ending)) && fileAt(file)
          ? ts.createSourceFile(
              file,
              readFileSync(path.join(root, file), 'utf8'),
              ts.ScriptTarget.Latest
            )
          : null
      );
    return parsed.get(file);
  };
  const exported = new Map();
  const exportsAt = (file) => {
    if (!exported.has(file)) exported.set(file, parse(file) && exportsOf(parse(file)));
    return exported.get(file);
  };

  // undefined: the file does not export the name.
  const lookup = (file, name, visiting) => {
    const key = `${file}#${name}`;
    const info = exportsAt(file);
    if (!info || visiting.has(key)) return undefined;
    visiting.add(key);
    const follow = ({ specifier, name: inner, typeOnly }) => {
      if (typeOnly) return [];
      const target = resolve(file, specifier);
      if (!target) return [];
      if (inner === '*') return [target];
      return lookup(target, inner, visiting) ?? [target];
    };
    const entry = info.exported.get(name);
    if (entry) {
      if (entry.typeOnly) return [];
      if ('value' in entry) return entry.value ? [file] : [];
      if ('local' in entry) {
        if (info.kinds.has(entry.local)) return info.kinds.get(entry.local) ? [file] : [];
        const imported = info.imports.get(entry.local);
        return imported ? follow(imported) : [file];
      }
      return follow(entry);
    }
    if (name === 'default') return undefined;
    const found = info.stars
      .filter((star) => !star.typeOnly)
      .map((star) => {
        const target = resolve(file, star.specifier);
        return target ? lookup(target, name, visiting) : undefined;
      })
      .filter((result) => result !== undefined);
    return found.length ? [...new Set(found.flat())] : undefined;
  };
  const declarers = (file, name) =>
    name === '*' ? [file] : (lookup(file, name, new Set()) ?? [file]);

  const statements = sourceFiles(root, blueprint.files).flatMap((file) =>
    statementsOf(parse(file)).map(({ line, specifier, typeOnly, names }) => ({
      file,
      line,
      specifier,
      target: resolve(file, specifier),
      typeOnly,
      names,
    }))
  );
  return { statements, resolve, declarers };
};

/** With `trace: values`: the files that declare each value name a statement imports. */
const tracedTargets = (model, statement) => {
  if (!statement.names.length) return [statement.target];
  return [
    ...new Set(
      statement.names
        .filter((item) => !item.typeOnly)
        .flatMap((item) => model.declarers(statement.target, item.name))
    ),
  ];
};

/** The deepest of `names` whose folder holds the file. */
const deepestArea = (areas, names, file) =>
  names
    .filter((name) => holds(areas[name], file))
    .sort((a, b) => areas[b].path.length - areas[a].path.length)[0];

/** A name in lower case with a hyphen at each case change. */
const suggestedName = (name) =>
  name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1-$2')
    .toLowerCase();

/** The finder of each rule kind, `(root, files, rule, blueprint, model)` -> sorted items. */
const FINDERS = {
  imports: (root, files, rule, { areas }, model) => {
    const bans = bansOf(rule);
    const entries = Object.entries(rule.entries ?? {});
    const edges = new Set();
    for (const statement of model().statements) {
      if (!statement.target) continue;
      const from = areasOf(areas, statement.file);
      if (rule.within && !rule.within.some((name) => from.includes(name))) continue;
      if ((rule.except ?? []).some((name) => from.includes(name))) continue;
      // A ban never judges an import whose file is itself inside the ban's target.
      const banned = bans
        .filter((ban) => from.includes(ban.from))
        .flatMap((ban) => ban.to)
        .filter((name) => !from.includes(name));
      const targets =
        rule.trace === 'values' ? tracedTargets(model(), statement) : [statement.target];
      for (const target of targets) {
        const to = areasOf(areas, target);
        const deep = entries.some(
          ([area, list]) =>
            to.includes(area) &&
            !from.includes(area) &&
            !(rule.valuesFree?.includes(area) && !statement.typeOnly) &&
            !list.some((file) => `${areas[area].path}/${file}` === target)
        );
        if (deep || to.some((name) => banned.includes(name)))
          edges.add(`${statement.file} -> ${target}`);
      }
    }
    return [...edges].sort();
  },
  text: (root, files, rule, { areas }) => {
    const breaks = textTest(rule);
    const judged = (file) => {
      const home = areasOf(areas, file);
      return (
        (!rule.within || rule.within.some((name) => home.includes(name))) &&
        !(rule.except ?? []).some((name) => home.includes(name))
      );
    };
    return files.filter(
      (file) => judged(file) && breaks(readFileSync(path.join(root, file), 'utf8'))
    );
  },
  // A file breaks the rule when its name carries the ending of an area it is
  // not in, when it is in an `every` area without that area's ending, or when
  // it does not match the style of the deepest styled area that holds it.
  names: (
    root,
    files,
    { endings = {}, every = [], free = [], styles = {}, unless = [] },
    { areas, files: { extensions } }
  ) => {
    const spared = unless.map((item) => new RegExp(item.pattern));
    const styled = Object.keys(styles);
    return files.flatMap((file) => {
      const base = path.posix.basename(file);
      if (spared.some((re) => re.test(base))) return [];
      const extension = extensions
        .filter((item) => base.endsWith(item))
        .reduce((longest, item) => (item.length > longest.length ? item : longest));
      const name = base.slice(0, -extension.length);
      const home = areasOf(areas, file);
      const items = [];
      if (
        Object.entries(endings).some(
          ([area, ending]) => name.endsWith(ending) && !home.includes(area)
        ) ||
        (!free.includes(name) &&
          every.some((area) => home.includes(area) && !name.endsWith(endings[area])))
      )
        items.push(file);
      const style = deepestArea(areas, styled, file);
      if (style && !free.includes(name) && !new RegExp(styles[style].pattern).test(base)) {
        // The kebab name is shown only where a style of the rule accepts it; otherwise the fix says what to do.
        const suggested = `${suggestedName(name)}${extension}`;
        // A .tsx context or provider is never hyphenated: its fix names the PascalCase form instead.
        // A .ts file named so (the extension's injected SolanaProvider) holds no React context.
        const accepted =
          !(extension === '.tsx' && /(context|provider)$/i.test(name)) &&
          styled.some((area) => new RegExp(styles[area].pattern).test(suggested));
        items.push(accepted ? `${file} -> ${suggested}` : file);
      }
      return items;
    });
  },
};

/** The same list checked both ways: nothing new, nothing stale. */
export const againstList = (found, known, label, fix, listFile) => {
  const errors = [];
  for (const item of found) {
    if (!known.includes(item)) errors.push(`${label}: ${item}\n  ${fix}`);
  }
  for (const item of known) {
    if (!found.includes(item))
      errors.push(`${label}: "${item}" is fixed. Delete it from the list in ${listFile}.`);
  }
  return errors;
};

/** The ids the manifests declare, one per folder of each directory. */
const powerupIdsIn = (root, dirs) =>
  dirs.flatMap((dir) =>
    isFolder(root, dir)
      ? readdirSync(path.join(root, dir))
          .map((name) => path.join(root, dir, name, 'manifest.ts'))
          .filter(existsSync)
          .map((file) => /^\s*id:\s*['"]([^'"]+)['"]/m.exec(readFileSync(file, 'utf8'))?.[1])
          .filter(Boolean)
      : []
  );

const nearestTsconfig = (root, file) => {
  for (let dir = path.dirname(file); dir !== '.' && dir !== ''; dir = path.dirname(dir)) {
    if (existsSync(path.join(root, dir, 'tsconfig.json'))) return dir;
  }
  return null;
};

const isTypePosition = (node) => {
  for (let at = node.parent; at; at = at.parent) {
    if (ts.isTypeNode(at)) return true;
    if (ts.isExpression(at) || ts.isStatement(at)) return false;
  }
  return false;
};

/** The id literals of a file that sit in a value position, by the parser alone. */
const idLiterals = (sourceFile, ids) => {
  const found = [];
  const visit = (node) => {
    if (
      ts.isStringLiteral(node) &&
      ids.includes(node.text) &&
      !ts.isImportDeclaration(node.parent) &&
      !ts.isExportDeclaration(node.parent) &&
      !(ts.isPropertyAssignment(node.parent) && node.parent.name === node) &&
      !isTypePosition(node)
    ) {
      found.push(node);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
};

/** Whether a file imports from a path that names one of the Powerup folders. */
const importsPowerups = (sourceFile, folderNames) =>
  sourceFile.statements.some(
    (s) =>
      (ts.isImportDeclaration(s) || ts.isExportDeclaration(s)) &&
      s.moduleSpecifier &&
      ts.isStringLiteral(s.moduleSpecifier) &&
      folderNames.some((name) => s.moduleSpecifier.text.includes(name))
  );

const partnerType = (checker, literal) => {
  const parent = literal.parent;
  if (
    ts.isBinaryExpression(parent) &&
    [
      ts.SyntaxKind.EqualsEqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsEqualsToken,
      ts.SyntaxKind.EqualsEqualsToken,
      ts.SyntaxKind.ExclamationEqualsToken,
    ].includes(parent.operatorToken.kind)
  ) {
    return checker.getTypeAtLocation(parent.left === literal ? parent.right : parent.left);
  }
  if (ts.isCaseClause(parent)) return checker.getTypeAtLocation(parent.parent.parent.expression);
  if (ts.isSatisfiesExpression(parent)) return checker.getTypeFromTypeNode(parent.type);
  return checker.getContextualType(literal);
};

/**
 * Every Powerup id (read from the manifests in the rule's areas) written
 * outside those areas and the `skip` files, against a partner that accepts any
 * string, in a file that imports Powerup code. The partner is the other
 * operand of `===`/`!==`, the `switch` subject of a `case`, the type after
 * `satisfies`, or the contextual type. The literal stays written, because the
 * build with Powerups off exports no manifest; what the compiler checks is the
 * partner's type. A partner typed with a union that does not accept every
 * string is another meaning of the word and is skipped. The parser picks the
 * candidate files; only those are type-checked, one program per tsconfig.
 * Ceiling: a `string`-typed id in a file that reaches Powerups only through a
 * parent's props is missed, and its fix is the same as for a hit.
 */
const powerupIdItems = (root, files, rule, { areas }) => {
  const dirs = (rule.areas ?? []).map((name) => areas[name].path);
  const owners = (rule.skip ?? []).map((item) => item.entry);
  const ids = powerupIdsIn(root, dirs);
  const folderNames = dirs.map((dir) => path.posix.basename(dir));
  const quoted = new RegExp(`['"](${ids.join('|')})['"]`);
  const byConfig = new Map();
  for (const file of files) {
    if (dirs.some((dir) => inside(file, dir)) || owners.includes(file)) continue;
    const text = readFileSync(path.join(root, file), 'utf8');
    if (!quoted.test(text)) continue;
    const parsed = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
    if (!importsPowerups(parsed, folderNames) || !idLiterals(parsed, ids).length) continue;
    const config = nearestTsconfig(root, file);
    if (config === null) continue;
    byConfig.set(config, [...(byConfig.get(config) ?? []), file]);
  }

  const hits = [];
  for (const [config, configFiles] of byConfig) {
    const configPath = path.join(root, config, 'tsconfig.json');
    const { config: json } = ts.readConfigFile(configPath, ts.sys.readFile);
    const { options } = ts.parseJsonConfigFileContent(json, ts.sys, path.dirname(configPath));
    const program = ts.createProgram(
      configFiles.map((file) => path.join(root, file)),
      { ...options, noEmit: true }
    );
    const checker = program.getTypeChecker();
    const anyString = checker.getStringType();
    for (const file of configFiles) {
      const sourceFile = program.getSourceFile(path.join(root, file));
      for (const literal of idLiterals(sourceFile, ids)) {
        const partner = partnerType(checker, literal);
        if (!partner || !checker.isTypeAssignableTo(anyString, partner)) continue;
        const line = sourceFile.getLineAndCharacterOfPosition(literal.getStart()).line + 1;
        hits.push({ key: `${file} ${literal.text}`, line });
      }
    }
  }
  const items = [...new Set(hits.map((hit) => hit.key))].sort();
  const detail = new Map(
    items.map((key) => {
      const lines = [...new Set(hits.filter((hit) => hit.key === key).map((hit) => hit.line))];
      return [
        key,
        `${key} (line${lines.length > 1 ? 's' : ''} ${lines.sort((x, y) => x - y).join(', ')})`,
      ];
    })
  );
  return { items, detail };
};

/**
 * The finders a `custom` rule names, each `find(root, files, rule, blueprint,
 * model)` -> sorted items, or `{ items, detail }` when a new item prints with
 * more than its key. `types: true` marks a finder that loads the type checker.
 */
const CUSTOM = {
  powerupIds: {
    types: true,
    areaCount: 1,
    // Run with or without types: an area with no manifest would otherwise pass in silence.
    validate: (root, rule, { areas }) => {
      const [area] = rule.areas;
      return powerupIdsIn(root, [areas[area].path]).length
        ? []
        : [
            bad(
              `rules.${rule.id}.areas`,
              `${area} (${areas[area].path}) holds no folder with a manifest.ts that declares an id.`,
              'Point areas at the area whose folders hold the Powerup manifests.'
            ),
          ];
    },
    find: powerupIdItems,
  },
  // Each folder directly under the areas holds `<Folder>.tsx` and `index.ts`.
  componentFolders: {
    find: (root, files, rule, { areas, files: { skip } }) =>
      (rule.areas ?? [])
        .flatMap((name) => {
          const dir = areas[name].path;
          return readdirSync(path.join(root, dir), { withFileTypes: true })
            .filter((entry) => entry.isDirectory() && !skip.folders.includes(entry.name))
            .flatMap((entry) =>
              [`${entry.name}.tsx`, 'index.ts']
                .filter((wanted) => !isFile(root, `${dir}/${entry.name}/${wanted}`))
                .map((wanted) => `${dir}/${entry.name}: ${wanted}`)
            );
        })
        .sort(),
  },
  // Two of the areas that import each other, every statement counted. An
  // allowed pair holds only while one of its two directions is type-only;
  // when both import a value, each value statement of the direction with
  // fewer of them (both, when equal) is its own item.
  twoWayPairs: {
    find: (root, files, rule, { areas }, model) => {
      const names = rule.areas ?? [];
      const edges = new Set();
      const values = new Map();
      for (const statement of model().statements) {
        if (!statement.target) continue;
        const from = deepestArea(areas, names, statement.file);
        const to = deepestArea(areas, names, statement.target);
        if (!from || !to || from === to) continue;
        edges.add(`${from} ${to}`);
        if (statement.typeOnly) continue;
        const key = `${from} ${to}`;
        values.set(key, [...(values.get(key) ?? []), statement]);
      }
      const pairs = [
        ...new Set(
          [...edges]
            .map((edge) => edge.split(' '))
            .filter(([from, to]) => edges.has(`${to} ${from}`))
            .map((pair) => pair.sort().join(' <-> '))
        ),
      ];
      const allowed = new Set(allowedEntries(rule));
      return [
        ...pairs,
        ...pairs
          .filter((pair) => allowed.has(pair))
          .flatMap((pair) => {
            const [a, b] = pair.split(' <-> ');
            const sides = [values.get(`${a} ${b}`) ?? [], values.get(`${b} ${a}`) ?? []];
            const fewest = Math.min(...sides.map((side) => side.length));
            return sides
              .filter((side) => fewest > 0 && side.length === fewest)
              .flat()
              .map(
                (statement) =>
                  `${pair} is allowed while one of its two directions imports types only: ${statement.file}:${statement.line} imports a value. Import a type only there, or move the pair to the owner's list.`
              );
          }),
      ].sort();
    },
  },
};

// The lists that spare code inside a rule's reach, beside `exceptions` and `allowed`.
export const SPARING = ['free', 'unless', 'valuesFree'];
// ponytail: free and unless stay unjudged until the owner decides the two
// entries of mobile-context-names that spare nothing today (index, and the
// .native/.off twins); add them here then.
const SPARING_JUDGED = ['valuesFree'];

/**
 * An entry of a sparing list is stale when the finder, run without it, reports
 * the same items: like an exception the code no longer needs, it goes.
 * `files.skip.folders` is not judged so: build folders (`dist`, `.expo`) exist
 * only after a build, so a fresh checkout would call them stale.
 */
const sparesNothing = (rule, items, run, sparing) =>
  sparing
    .filter((key) => Array.isArray(rule[key]))
    .flatMap((key) =>
      rule[key]
        .filter((entry, n) => {
          const again = run({ ...rule, [key]: rule[key].filter((other, m) => m !== n) });
          return again.length === items.length && again.every((item, m) => item === items[m]);
        })
        .map(
          (entry) =>
            `${rule.label} ${key}: "${entry?.pattern ?? entry}" spares nothing: the rule reports the same without it. Delete it from the list in ${BLUEPRINT_FILE}.`
        )
    );

const needsTypes = (rule) => rule.kind === 'custom' && Boolean(CUSTOM[rule.finder]?.types);

export const check = (
  root,
  loaded = loadBlueprint(root),
  { types = true, sparing = SPARING_JUDGED } = {}
) => {
  const { blueprint, errors } = loaded;
  if (errors.length) return errors;
  const files = sourceFiles(root, blueprint.files);
  let built;
  const model = () => (built ??= importModel(root, blueprint));
  const ruleFindings = blueprint.rules.flatMap((rule) => {
    const invalid =
      (rule.kind === 'custom' && CUSTOM[rule.finder].validate?.(root, rule, blueprint)) || [];
    if (invalid.length) return invalid;
    // Skipped (the commit hook leaves the type checker to CI), so its list is not called stale.
    if (!types && needsTypes(rule)) return [];
    const result =
      rule.kind === 'custom'
        ? CUSTOM[rule.finder].find(root, files, rule, blueprint, model)
        : FINDERS[rule.kind](root, files, rule, blueprint, model);
    const { items, detail } = Array.isArray(result) ? { items: result } : result;
    const stale =
      rule.kind === 'custom'
        ? []
        : sparesNothing(
            rule,
            items,
            (without) => FINDERS[rule.kind](root, files, without, blueprint, model),
            sparing
          );
    const errors = againstList(
      items,
      [...rule.exceptions, ...allowedEntries(rule)],
      rule.label,
      rule.fix,
      BLUEPRINT_FILE
    );
    if (!detail) return [...errors, ...stale];
    return errors.map((error) => {
      const item = items.find((key) => error.startsWith(`${rule.label}: ${key}\n`));
      return item ? error.replace(item, detail.get(item)) : error;
    });
  });
  return [...ruleFindings, ...unresolvedFindings(model(), blueprint)];
};

/** Whether a specifier names a repository path: relative, a package of `resolve`, or an alias. */
const namesRepository = ({ resolve }, specifier) =>
  ['.', '..'].includes(specifier) ||
  specifier.startsWith('./') ||
  specifier.startsWith('../') ||
  Object.keys(resolve.packages).some(
    (name) => specifier === name || specifier.startsWith(`${name}/`)
  ) ||
  resolve.aliases.some((alias) => specifier.startsWith(alias.prefix));

/** A repository specifier that resolves to no file would escape every imports rule unseen. */
const unresolvedFindings = (model, blueprint) =>
  [
    ...new Set(
      model.statements
        .filter((statement) => !statement.target && namesRepository(blueprint, statement.specifier))
        .map((statement) => `${statement.file} -> ${statement.specifier}`)
    ),
  ]
    .sort()
    .map(
      (item) =>
        `unresolved import: ${item}\n  Fix the path, or add the folder it names to resolve in architecture.yaml.`
    );

/** Every rule by its label with its exception count, in blueprint order. */
export const summaryLine = ({ rules }, { types = true } = {}) => {
  const counts = rules.map((rule) => `${rule.exceptions.length} ${rule.label}`);
  const list =
    counts.length > 1 ? `${counts.slice(0, -1).join(', ')} and ${counts.at(-1)}` : counts[0];
  const skipped = !types && rules.some(needsTypes);
  return `architecture: no new finding (${list} entries left to fix${skipped ? '; the Powerup-id rule was skipped, CI runs it' : ''})`;
};

const PAGE = 'docs/ARCHITECTURE-RULES.md';
const GENERATE = 'pnpm generate:architecture';
const code = (text) => `\`${text}\``;
const table = (head, rows) =>
  [head, head.map(() => '---'), ...rows]
    .map((cells) => `| ${cells.map((cell) => cell.replaceAll('|', '\\|')).join(' | ')} |`)
    .join('\n');
const codes = (items) => (items.length ? items.map(code).join(', ') : 'none');
const bullets = (items) => items.map((item) => `- ${item}`).join('\n');
const patterns = (items) => items.map((item) => code(item.pattern)).join(', ');

/** The blocks a rule adds after its statement and fix, by kind. */
const KIND_BLOCKS = {
  imports: (rule, { areas }) => {
    const names = Object.keys(areas);
    const inFlow = (rule.flow ?? []).flat();
    const banned = new Map();
    for (const { from, to } of bansOf(rule))
      banned.set(from, new Set([...(banned.get(from) ?? []), ...to]));
    const side = names.filter(
      (name) => (rule.bans ?? []).some((ban) => ban.from === name) && !inFlow.includes(name)
    );
    return [
      ...(rule.flow
        ? [
            `Flow: ${rule.flow.map((step) => [step].flat().map(code).join(' / ')).join(' → ')}. A step never imports an earlier step, and may import a later one unless the table below bans it.`,
          ]
        : []),
      ...(rule.flow && side.length
        ? [`Side areas, outside the flow: ${side.map(code).join(', ')}.`]
        : []),
      ...(banned.size
        ? [
            table(
              ['Area', 'May not import'],
              names
                .filter((name) => banned.has(name))
                .map((name) => [
                  code(name),
                  names
                    .filter((other) => banned.get(name).has(other))
                    .map(code)
                    .join(', '),
                ])
            ),
            'Any other area may be imported. An import whose file is itself inside a banned area is not judged by that ban.',
          ]
        : []),
      ...(rule.entries
        ? [
            'From outside an area, an import reaches only one of its entries:',
            table(
              ['Area', 'Entries'],
              Object.entries(rule.entries).map(([area, list]) => [
                code(area),
                list.map((file) => code(`${areas[area].path}/${file}`)).join(', '),
              ])
            ),
          ]
        : []),
      ...(rule.valuesFree
        ? [
            `A value import into ${codes(rule.valuesFree)} is not judged against the entries; a type-only import is.`,
          ]
        : []),
      ...(rule.within ? [`Only files in ${codes(rule.within)} are judged.`] : []),
      ...(rule.except ? [`Files in ${codes(rule.except)} are not judged.`] : []),
      ...(rule.trace === 'values'
        ? [
            'Each value name is judged at the file that declares it, through re-exports; a type-only name is not judged.',
          ]
        : []),
    ];
  },
  text: ({ match, unless = [], within, except }) => [
    'A file breaks the rule when it matches any of:',
    bullets(match.map((item) => code(item.pattern))),
    ...(unless.length
      ? ['unless it also matches:', bullets(unless.map((item) => code(item.pattern)))]
      : []),
    ...(within ? [`Only files in ${codes(within)} are judged.`] : []),
    ...(except ? [`Files in ${codes(except)} are not judged.`] : []),
  ],
  custom: ({ finder, areas = [], skip = [] }) => [
    `Found by the script's ${code(finder)} finder${CUSTOM[finder]?.types ? ', which needs the type checker' : ''}.${areas.length ? ` It reads ${codes(areas)}.` : ''}`,
    ...(skip.length
      ? ['Not judged:', bullets(skip.map(({ entry, why }) => `${code(entry)}: ${why}`))]
      : []),
  ],
  names: ({ endings, every = [], free = [], styles, unless = [] }) => [
    ...(endings
      ? [
          "A file's name is its file name without the extension. A name that carries an area's ending lives in that area. Where the last column says yes, every file of the area carries it.",
          table(
            ['Area', 'File names end in', 'Every file'],
            Object.entries(endings).map(([area, ending]) => [
              code(area),
              code(ending),
              every.includes(area) ? 'yes' : 'no',
            ])
          ),
          `Names that need no ending where every file carries one: ${codes(free)}.`,
        ]
      : []),
    ...(styles
      ? [
          'A file name, with its extension, matches the pattern of the deepest area that holds it and has one.',
          table(
            ['Area', 'File names match', 'Matches', 'Does not match'],
            Object.entries(styles).map(([area, item]) => [
              code(area),
              code(item.pattern),
              code(item.matches),
              code(item.doesNotMatch),
            ])
          ),
          `Not judged by the patterns: the names ${codes(free)}.`,
        ]
      : []),
    ...(unless.length ? [`Not judged at all: a file name matching ${patterns(unless)}.`] : []),
  ],
};

/** The page of the blueprint, from its data alone, so the same blueprint gives the same bytes. */
export const renderRules = (blueprint) => {
  const { files, areas, outside, rules } = blueprint;
  return `${[
    '# Architecture rules',
    `This page is generated from ${code(BLUEPRINT_FILE)} by ${code(GENERATE)}. Never edit it by hand: ${code('pnpm check:architecture')} fails when it differs. How a place that breaks a rule is classified: ${code('docs/ARCHITECTURE-EXCEPTIONS.md')}.`,
    '## Areas',
    table(
      ['Area', 'Folder', 'Purpose'],
      Object.entries(areas).map(([name, area]) => [
        code(name),
        `${code(area.path)}${area.filesOnly ? ', the files directly in it' : ''}`,
        area.purpose,
      ])
    ),
    'A file belongs to every area whose folder holds it; an area marked "the files directly in it" holds no file of its subfolders.',
    '## Folders outside the areas',
    table(
      ['Folder', 'Reason'],
      outside.map((item) => [code(item.path), item.reason])
    ),
    'A folder here belongs to no area of its own, so a rule that names a narrower area does not reach it; the workspace area that holds it and the rules that name no area still judge its files. A folder listed directly under a workspace folder holds no root, so no rule reads it. A new folder under a root, or a new folder of a workspace that holds files the rules read, must join one of the two tables or `files.roots` unless its name is listed under skipped folders below.',
    '## Files the rules read',
    `Every rule reads each file under a root whose name ends with an extension, except inside a skipped folder or with a skipped ending. Not read: files with other extensions, and files directly in a workspace folder (its configuration). A folder outside ${WORKSPACE_PARENTS.map((rel) => code(`${rel}/`)).join(' and ')} is not read unless it is a root, and a symlinked folder is not followed. In a file that is read, an ${code('import()')} or ${code('require()')} whose argument is not a literal string is not followed.`,
    bullets([
      `Roots: ${codes(files.roots)}`,
      `Extensions: ${codes(files.extensions)}`,
      `Skipped folders: ${codes(files.skip.folders)}`,
      `Skipped endings: ${codes(files.skip.endings)}`,
    ]),
    '## Rules',
    "Each list is checked both ways: a new item fails, and an entry the code no longer has fails until it is deleted. Adding an entry needs the owner's agreement in the pull request.",
    ...rules.flatMap((rule) => [
      `### ${rule.label}`,
      rule.statement,
      `Fix: ${rule.fix}`,
      ...KIND_BLOCKS[rule.kind](rule, blueprint),
      `Exceptions (${rule.exceptions.length}): ${rule.exceptionsNote}`,
      rule.exceptions.length ? bullets(rule.exceptions.map(code)) : 'None.',
      ...(rule.allowed?.length
        ? [
            `Allowed by design (${rule.allowed.length}): the rule's finder reports these and they stay.`,
            bullets(rule.allowed.map(({ entry, why }) => `${code(entry)}: ${why}`)),
          ]
        : []),
    ]),
  ].join('\n\n')}\n`;
};

export const freshness = (root, blueprint) =>
  generatedFindings(
    root,
    new Map([[PAGE, renderRules(blueprint)]]),
    GENERATE,
    'architecture.yaml renders'
  );

const allowedEntries = (rule) => (rule.allowed ?? []).map((item) => item.entry);

/**
 * Every list that takes code out of a rule's reach, as `[name, entries]`: the
 * skipped folders and endings, `outside`, and per rule (by id, which a
 * renamed label keeps) its `exceptions`, `allowed`, free names, `unless`
 * patterns, `valuesFree` areas, custom `skip` files and text `except` areas.
 */
const exemptionLists = ({ files, outside, rules }) => [
  ['skipped folders', files?.skip?.folders ?? []],
  ['skipped endings', files?.skip?.endings ?? []],
  ['outside', (outside ?? []).map((item) => item.path)],
  ...(rules ?? []).flatMap((rule) => [
    [`${rule.id} exceptions`, rule.exceptions ?? []],
    [`${rule.id} allowed`, allowedEntries(rule)],
    [`${rule.id} free`, rule.free ?? []],
    [`${rule.id} unless`, (rule.unless ?? []).map((item) => item.pattern)],
    [`${rule.id} valuesFree`, rule.valuesFree ?? []],
    [`${rule.id} skip`, (rule.skip ?? []).map((item) => item.entry)],
    [`${rule.id} except`, rule.except ?? []],
  ]),
];

/**
 * The entries the `head` blueprint has in a list of exemptions that `base`
 * does not, as `list: entry`. An entry moved from `exceptions` to `allowed`
 * counts: staying for good is a decision too.
 */
export const grownLists = (base, head) => {
  const before = new Map(exemptionLists(base));
  const roots = head.files?.roots ?? [];
  return [
    ...exemptionLists(head).flatMap(([name, entries]) =>
      entries
        .filter((entry) => !(before.get(name) ?? []).includes(entry))
        .map((entry) => `${name}: ${entry}`)
    ),
    // filesOnly on an area the base already has takes its subfolders' files out of it.
    ...Object.entries(head.areas ?? {})
      .filter(
        ([name, area]) => area?.filesOnly && base.areas?.[name] && !base.areas[name].filesOnly
      )
      .map(([name]) => `areas: ${name} filesOnly`),
    // A root taken out of files.roots takes its files out of every rule.
    ...(base.files?.roots ?? [])
      .filter((rel) => !roots.includes(rel))
      .map((rel) => `roots removed: ${rel}`),
    ...(base.files?.extensions ?? [])
      .filter((ext) => !(head.files?.extensions ?? []).includes(ext))
      .map((ext) => `extensions removed: ${ext}`),
    ...Object.entries(base.areas ?? {})
      .filter(([name, area]) => head.areas?.[name] && head.areas[name].path !== area?.path)
      .map(([name]) => `areas changed: ${name} path`),
    ...resolveChanges(base.resolve ?? {}, head.resolve ?? {}),
    // How an existing rule judges is the owner's decision, tightening included.
    ...(base.rules ?? []).flatMap((rule) => {
      const after = (head.rules ?? []).find((other) => other.id === rule.id);
      if (!after) return [`rules removed: ${rule.id}`];
      return [...new Set([...Object.keys(rule), ...Object.keys(after)])]
        .filter((field) => !NOT_JUDGING.has(field))
        .filter((field) => judging(rule[field]) !== judging(after[field]))
        .map((field) => `${rule.id} changed: ${field}`);
    }),
  ];
};

/** What decides the file an import reaches: each package's folders, and the aliases in order. */
const resolveChanges = (before, after) => {
  const names = new Set([
    ...Object.keys(before.packages ?? {}),
    ...Object.keys(after.packages ?? {}),
  ]);
  // Compared field by field; the joined text is only how a change is shown.
  const key = (item) => JSON.stringify([item?.prefix, item?.in, item?.to]);
  const shown = (item) => `${item?.prefix} in ${item?.in} -> ${item?.to}`;
  const was = before.aliases ?? [];
  const now = after.aliases ?? [];
  const added = now.filter((item) => !was.some((other) => key(other) === key(item)));
  const removed = was.filter((item) => !now.some((other) => key(other) === key(item)));
  return [
    ...[...names]
      .filter((name) => judging(before.packages?.[name]) !== judging(after.packages?.[name]))
      .map((name) => {
        const change = !before.packages?.[name]
          ? 'added'
          : !after.packages?.[name]
            ? 'removed'
            : 'changed';
        return `resolve: package ${name} ${change}`;
      }),
    ...added.map((item) => `resolve: alias added ${shown(item)}`),
    ...removed.map((item) => `resolve: alias removed ${shown(item)}`),
    ...(!added.length &&
    !removed.length &&
    JSON.stringify(was.map(key)) !== JSON.stringify(now.map(key))
      ? ['resolve: aliases reordered']
      : []),
  ];
};

// A rule's id, its prose and examples, and the lists exemptionLists already watches.
const NOT_JUDGING = new Set([
  'id',
  'label',
  'statement',
  'fix',
  'why',
  'exceptionsNote',
  'matches',
  'doesNotMatch',
  'exceptions',
  'allowed',
  'free',
  'unless',
  'valuesFree',
  'skip',
  'except',
]);

/** A field's value as text, with keys sorted and prose and examples left out. */
const judging = (value) =>
  JSON.stringify(value ?? null, (key, inner) =>
    isMapping(inner)
      ? Object.fromEntries(
          Object.keys(inner)
            .filter((name) => !NOT_JUDGING.has(name))
            .sort()
            .map((name) => [name, inner[name]])
        )
      : inner
  );

/** `--grown-since <file>`: the lines to print and the exit code. */
export const grownSince = (root, baseFile) => {
  const head = loadBlueprint(root, { tree: false });
  if (head.errors.length) return { lines: head.errors, code: 1 };
  let base;
  try {
    base = load(readFileSync(baseFile, 'utf8'));
  } catch (error) {
    return {
      lines: [`--grown-since: cannot read the earlier blueprint: ${error.message}`],
      code: 1,
    };
  }
  if (!isMapping(base))
    return { lines: ['--grown-since: the earlier blueprint is not a mapping.'], code: 1 };
  const grown = grownLists(base, head.blueprint);
  return grown.length
    ? {
        lines: [
          ...grown,
          `\narchitecture: ${grown.length} new exemption(s) in ${BLUEPRINT_FILE}. Each one is a decision of the owner.`,
        ],
        code: 1,
      }
    : { lines: ['architecture: no list of exemptions grew.'], code: 0 };
};

// A symlink to this file runs it too.
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const since = process.argv.indexOf('--grown-since');
  if (since !== -1) {
    const { lines, code } = grownSince(root, process.argv[since + 1] ?? '');
    (code ? console.error : console.log)(lines.join('\n'));
    process.exit(code);
  }
  const write = process.argv.includes('--write');
  const types = !process.argv.includes('--no-types');
  const loaded = loadBlueprint(root);
  if (loaded.errors.length) {
    console.error(loaded.errors.join('\n'));
    console.error(
      `\narchitecture: ${loaded.errors.length} finding(s)${write ? ', nothing written' : ''}.`
    );
    process.exit(1);
  }
  if (write) {
    mkdirSync(path.join(root, path.dirname(PAGE)), { recursive: true });
    writeFileSync(path.join(root, PAGE), renderRules(loaded.blueprint));
    console.log(`architecture: wrote ${PAGE}.`);
    process.exit(0);
  }
  const errors = [...check(root, loaded, { types }), ...freshness(root, loaded.blueprint)];
  if (errors.length) {
    console.error(errors.join('\n'));
    console.error(`\narchitecture: ${errors.length} finding(s).`);
    process.exit(1);
  }
  console.log(summaryLine(loaded.blueprint, { types }));
}
