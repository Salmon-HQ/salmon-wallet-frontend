#!/usr/bin/env node
/**
 * Draws docs/architecture-diagram.svg: the wallet's code as five blocks and
 * the arrows between them, from architecture.yaml and the imports the
 * architecture check reads. `--write` writes the file; without it the script
 * fails when the file differs from what it would draw, as the rules page does.
 *
 * The drawing holds no count and no file name, so it changes only when a
 * block gains or loses an arrow, a rule changes, or a Powerup is added.
 */
import { existsSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generatedFindings, importModel, loadBlueprint } from './check-architecture.mjs';

const FILE = 'docs/architecture-diagram.svg';
const POWERUPS = 'packages/shared/src/powerups';

// The two blocks no rule names: the screen logic and the Powerups.
const SHARED_BLOCKS = [
  ['shared-hooks', 'shared-contexts', 'shared-providers', 'shared-kit'],
  ['shared-powerups'],
];

const inside = (file, folder) => file === folder || file.startsWith(`${folder}/`);

/** The five blocks, each a list of areas. The screen rule names the first two and the last. */
export const blocksOf = (blueprint) => {
  const reach = blueprint.rules.find((rule) => rule.id === 'screen-reach')?.bans ?? [];
  if (!reach.length)
    throw new Error(
      'architecture.yaml has no rule screen-reach with bans, and the drawing is built on it.\n  Restore the rule, or redraw scripts/architecture-diagram.mjs without it.'
    );
  const missing = SHARED_BLOCKS.flat().filter((id) => !blueprint.areas[id]);
  if (missing.length)
    throw new Error(
      `architecture.yaml has no area ${missing.join(', ')}.\n  Give SHARED_BLOCKS in scripts/architecture-diagram.mjs the area's new name.`
    );
  const screens = [...new Set(reach.map((ban) => ban.from))];
  return {
    mobile: screens.filter((id) => id.startsWith('mobile')),
    extension: screens.filter((id) => !id.startsWith('mobile')),
    logic: SHARED_BLOCKS[0],
    powerups: SHARED_BLOCKS[1],
    core: [...new Set(reach.flatMap((ban) => ban.to))],
  };
};

/** Every pair of blocks joined by an import of a value, as `from>to`, counted where the value is declared. */
export const arrowsOf = (blueprint, model) => {
  const blocks = blocksOf(blueprint);
  const areas = Object.entries(blueprint.areas);
  const blockOf = (file) => {
    let best = null;
    for (const [id, area] of areas) {
      if (inside(file, area.path) && (!best || area.path.length > best[1].path.length))
        best = [id, area];
    }
    return best && Object.keys(blocks).find((name) => blocks[name].includes(best[0]));
  };
  const found = new Set();
  for (const statement of model.statements) {
    if (!statement.target || statement.typeOnly) continue;
    const from = blockOf(statement.file);
    if (!from) continue;
    const names = statement.names ?? [];
    // A side-effect import and a namespace reach the file itself; a named import reaches
    // where each value is declared, and a name that is a type declares none.
    const whole = !names.length || names.some((name) => name.name === '*');
    const ends = whole
      ? [statement.target]
      : names
          .filter((name) => !name.typeOnly)
          .flatMap((name) => [...model.declarers(statement.target, name.name)]);
    for (const file of ends) {
      const to = blockOf(file);
      if (to && to !== from) found.add(`${from}>${to}`);
    }
  }
  return [...found].sort();
};

// Where each arrow runs. An arrow the code has and this table lacks stops the script:
// the picture would be hiding a dependency.
const ROUTES = {
  'mobile>logic': 'M385 132 V256',
  'extension>logic': 'M695 132 V256',
  // One arrow for both: it leaves the frame that holds the two sets of screens.
  'mobile>powerups': 'M120 156 V256',
  'extension>powerups': 'M120 156 V256',
  'powerups>logic': 'M256 318 H314',
  'powerups>core': 'M120 374 V464',
  'logic>core': 'M590 374 V464',
};
const BOXES = {
  mobile: [240, 48, 290, 84, 'Mobile screens', ['drawn for the phone']],
  extension: [550, 48, 290, 84, 'Extension screens', ['drawn for the browser']],
  logic: [
    320,
    262,
    540,
    112,
    'Screen logic',
    ['what each flow decides, written once for both apps'],
  ],
  core: [20, 470, 840, 84, 'Wallet core', ['keys, signing, the blockchains, the Salmon backend']],
};

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const wrap = (text, width) =>
  text.split(' ').reduce(
    (rows, word) => {
      const row = `${rows.at(-1)} ${word}`.trim();
      if (row.length > width && rows.at(-1)) rows.push(word);
      else rows[rows.length - 1] = row;
      return rows;
    },
    ['']
  );

export const render = (arrows, powerupIds) => {
  const unknown = arrows.filter((arrow) => !ROUTES[arrow]);
  if (unknown.length)
    throw new Error(
      `the code has an arrow the drawing has no place for: ${unknown.join(', ')}.\n  Add it to ROUTES in scripts/architecture-diagram.mjs, or remove the import.`
    );
  const notes = wrap(`optional add-ons: ${powerupIds.join(', ')}`, 28);
  if (notes.length > 3)
    throw new Error(
      'the Powerups box has no room for one more name.\n  Make the box taller in scripts/architecture-diagram.mjs, or shorten its note.'
    );
  const boxes = { ...BOXES, powerups: [20, 262, 236, 112, 'Powerups', notes] };
  const out = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 580" font-family="system-ui, -apple-system, \'Segoe UI\', sans-serif" role="img" aria-labelledby="t d">',
    '<title id="t">How the wallet\'s code is layered</title>',
    '<desc id="d">Screens use the screen logic and the Powerups. The screen logic and the Powerups use the wallet core. A screen never uses the wallet core directly.</desc>',
    '<defs><marker id="a" viewBox="0 0 10 10" refX="8" refY="5" markerUnits="userSpaceOnUse" markerWidth="14" markerHeight="14" orient="auto"><path d="M0 0L10 5L0 10z" fill="#2663eb"/></marker></defs>',
    '<rect width="960" height="580" fill="#fcfcfd"/>',
    '<rect x="20" y="24" width="840" height="132" rx="14" fill="none" stroke="#d9dbe0" stroke-dasharray="4 5"/>',
    '<text x="40" y="62" font-size="12" letter-spacing=".06em" fill="#60646c">SCREENS</text>',
    '<text x="40" y="86" font-size="13.5" fill="#60646c">what the user</text>',
    '<text x="40" y="104" font-size="13.5" fill="#60646c">sees and taps</text>',
  ];
  for (const [x, y, width, height, title, notes] of Object.values(boxes)) {
    out.push(
      `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="12" fill="#fff" stroke="#d9dbe0" stroke-width="1.5"/>`,
      `<text x="${x + 20}" y="${y + 34}" font-size="19" font-weight="650" fill="#1c2024">${escape(title)}</text>`,
      ...notes.map(
        (note, row) =>
          `<text x="${x + 20}" y="${y + 58 + row * 18}" font-size="13.5" fill="#60646c">${escape(note)}</text>`
      )
    );
  }
  for (const route of new Set(arrows.map((arrow) => ROUTES[arrow])))
    out.push(
      `<path d="${route}" fill="none" stroke="#2663eb" stroke-width="4" stroke-linecap="round" marker-end="url(#a)"/>`
    );
  if (arrows.includes('powerups>core'))
    out.push(
      '<text x="134" y="414" font-size="13" fill="#60646c">reads and asks,</text>',
      '<text x="134" y="432" font-size="13" fill="#60646c">never signs</text>'
    );
  out.push(
    '<path d="M860 90 H910 V512 H866" fill="none" stroke="#c62a2f" stroke-width="2.5" stroke-dasharray="7 7"/>',
    '<circle cx="910" cy="278" r="13" fill="#fcfcfd"/>',
    '<path d="M902 270 L918 286 M918 270 L902 286" stroke="#c62a2f" stroke-width="2.5" stroke-linecap="round"/>',
    '<text x="916" y="312" font-size="13" font-weight="650" fill="#c62a2f" transform="rotate(90 916 312)">never directly</text>',
    '</svg>'
  );
  return `${out.join('\n')}\n`;
};

/** A Powerup is a folder that holds its own contract. */
export const powerupIds = (root) =>
  readdirSync(path.join(root, POWERUPS), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => existsSync(path.join(root, POWERUPS, name, `${name}.contract.yaml`)))
    .sort();

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const { blueprint, errors } = loadBlueprint(root);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exit(1);
  }
  let svg;
  try {
    svg = render(arrowsOf(blueprint, importModel(root, blueprint)), powerupIds(root));
  } catch (error) {
    console.error(`architecture diagram: ${error.message}`);
    process.exit(1);
  }
  if (process.argv.includes('--write')) {
    writeFileSync(path.join(root, FILE), svg);
    console.log(`wrote ${FILE}`);
  } else {
    const findings = generatedFindings(
      root,
      new Map([[FILE, svg]]),
      'pnpm generate:architecture',
      'architecture.yaml and the imports draw'
    );
    if (findings.length) {
      console.error(findings.join('\n'));
      process.exit(1);
    }
    console.log(`architecture diagram: ${FILE} is current`);
  }
}
