#!/usr/bin/env node
// Maps changed files to the review rule docs that govern them (map.json).
// Deterministic on purpose: the model never matches globs itself.
//
//   node match.mjs [file ...]        files as args, or one per line on stdin
//   node match.mjs --json            same, machine-readable
//   node match.mjs --check           lint the map: every tracked file under
//                                    map.coverage has a rule (or is ignored),
//                                    every referenced doc exists, every rule
//                                    doc is referenced
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SKILL_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Minimal glob → RegExp: `**`, `*`, `?`, `{a,b}`. Paths are repo-relative, `/`-separated. */
export function globToRegExp(glob) {
  return new RegExp(`^${globSource(glob)}$`);
}

function globSource(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?';
        } else {
          re += '.*';
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else if (c === '{') {
      const end = glob.indexOf('}', i);
      if (end === -1) throw new Error(`Unclosed { in glob: ${glob}`);
      const alts = glob
        .slice(i + 1, end)
        .split(',')
        .map(globSource);
      re += `(?:${alts.join('|')})`;
      i = end;
    } else {
      re += c.replace(/[.+^$()|[\]\\]/g, '\\$&');
    }
  }
  return re;
}

export function loadMap(skillDir = SKILL_DIR) {
  return JSON.parse(readFileSync(join(skillDir, 'map.json'), 'utf8'));
}

/** Which rule docs apply to which of `files`. */
export function matchFiles(map, files) {
  const ignore = (map.ignore ?? []).map(globToRegExp);
  const rules = map.rules.map(r => ({ ...r, res: r.paths.map(globToRegExp) }));
  const hits = new Map();
  const unmatched = [];
  const ignored = [];
  for (const file of files) {
    if (ignore.some(re => re.test(file))) {
      ignored.push(file);
      continue;
    }
    let matched = false;
    for (const rule of rules) {
      if (rule.res.some(re => re.test(file))) {
        matched = true;
        if (!hits.has(rule.id)) hits.set(rule.id, []);
        hits.get(rule.id).push(file);
      }
    }
    if (!matched) unmatched.push(file);
  }
  return {
    always: map.always ?? [],
    rules: rules
      .filter(r => hits.has(r.id))
      .map(r => ({
        id: r.id,
        doc: r.doc,
        deep: deepFor(r, hits.get(r.id)),
        files: hits.get(r.id),
      })),
    unmatched,
    ignored,
  };
}

/**
 * Deep docs of a rule that apply to its matched files. An entry is a doc path
 * (always applies) or { doc, paths } (applies when a matched file hits paths).
 */
function deepFor(rule, files) {
  return (rule.deep ?? [])
    .filter(
      d =>
        typeof d === 'string' || d.paths.map(globToRegExp).some(re => files.some(f => re.test(f)))
    )
    .map(d => (typeof d === 'string' ? d : d.doc));
}

/** Problems with the map; empty array = healthy. */
export function checkMap(map, { skillDir, repoRoot, trackedFiles }) {
  const errors = [];
  const ids = new Set();
  for (const rule of map.rules) {
    if (ids.has(rule.id)) errors.push(`duplicate rule id: ${rule.id}`);
    ids.add(rule.id);
    if (!rule.paths?.length) errors.push(`rule ${rule.id} has no paths`);
    for (const g of rule.paths ?? []) {
      try {
        globToRegExp(g);
      } catch (e) {
        errors.push(`rule ${rule.id}: ${e.message}`);
      }
    }
  }
  const referenced = new Set([...(map.always ?? []), ...map.rules.map(r => r.doc)]);
  for (const doc of referenced) {
    if (!existsSync(join(skillDir, doc))) errors.push(`missing rule doc: ${doc}`);
  }
  for (const rule of map.rules) {
    for (const entry of rule.deep ?? []) {
      const deep = typeof entry === 'string' ? entry : entry.doc;
      if (!existsSync(join(repoRoot, deep)))
        errors.push(`rule ${rule.id}: missing deep doc ${deep}`);
    }
  }
  const rulesDir = join(skillDir, 'rules');
  if (existsSync(rulesDir)) {
    for (const f of readdirSync(rulesDir).filter(n => n.endsWith('.md'))) {
      if (!referenced.has(`rules/${f}`)) errors.push(`rule doc not in map.json: rules/${f}`);
    }
  }
  const roots = map.coverage ?? [];
  const covered = trackedFiles.filter(f => roots.some(root => f.startsWith(root)));
  const { unmatched } = matchFiles(map, covered);
  for (const f of unmatched)
    errors.push(`no rule covers ${f} (add a path to a rule or to "ignore")`);
  return errors;
}

/** Absolute path of the sibling repo (frontend <-> backend), or null. */
export function siblingDir(map, env = process.env) {
  if (env.SIBLING_REPO_DIR)
    return existsSync(env.SIBLING_REPO_DIR) ? resolve(env.SIBLING_REPO_DIR) : null;
  if (!map.sibling) return null;
  try {
    // --git-common-dir resolves to the main checkout's .git even inside a worktree.
    const common = git(['rev-parse', '--path-format=absolute', '--git-common-dir']);
    const candidate = join(dirname(dirname(common)), map.sibling);
    return existsSync(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

function git(args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trim();
}

function readStdin() {
  try {
    return readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

export function formatReport(result, { skillRel, sibling }) {
  const out = [
    '# LOAD = read now. DEEP = read only if the diff changes the logic that doc describes.',
  ];
  for (const doc of result.always) out.push(`LOAD ${skillRel}/${doc}  (always)`);
  for (const r of result.rules) {
    out.push(`LOAD ${skillRel}/${r.doc}  [${r.id}] ${r.files.length} file(s)`);
    for (const f of r.files) out.push(`  ${f}`);
    for (const d of r.deep) out.push(`  DEEP ${d}`);
  }
  if (result.unmatched.length) {
    out.push('CORE-ONLY (no area rule; review with the core rules)');
    for (const f of result.unmatched) out.push(`  ${f}`);
  }
  if (result.ignored.length) out.push(`IGNORED ${result.ignored.join(' ')}`);
  out.push(
    sibling
      ? `SIBLING ${sibling}`
      : 'SIBLING not found (report cross-repo contract checks as "not verified")'
  );
  return out.join('\n');
}

function main(argv) {
  const map = loadMap();
  const repoRoot = git(['rev-parse', '--show-toplevel']);
  const skillRel = relative(repoRoot, SKILL_DIR);
  if (argv.includes('--check')) {
    const trackedFiles = git(['ls-files']).split('\n').filter(Boolean);
    const errors = checkMap(map, { skillDir: SKILL_DIR, repoRoot, trackedFiles });
    if (errors.length) {
      console.error(`code-review map check failed (${skillRel}/map.json):`);
      for (const e of errors) console.error(`  - ${e}`);
      process.exit(1);
    }
    console.log(`code-review map OK (${map.rules.length} rules)`);
    return;
  }
  const args = argv.filter(a => !a.startsWith('--'));
  const files = (args.length ? args : readStdin().split('\n')).map(f => f.trim()).filter(Boolean);
  const result = matchFiles(map, files);
  const sibling = siblingDir(map);
  if (argv.includes('--json')) {
    console.log(JSON.stringify({ ...result, skillDir: skillRel, sibling }, null, 2));
  } else {
    console.log(formatReport(result, { skillRel, sibling }));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}
