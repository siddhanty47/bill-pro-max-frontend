// node --test .claude/skills/code-review/scripts/match.test.mjs
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import { checkMap, globToRegExp, matchFiles, siblingDir } from './match.mjs';

test('globToRegExp: ** spans folders, * stays inside one', () => {
  assert.ok(globToRegExp('src/**').test('src/a/b/c.ts'));
  assert.ok(globToRegExp('src/**/*.ts').test('src/a.ts'));
  assert.ok(globToRegExp('src/**/*.ts').test('src/a/b.ts'));
  assert.ok(!globToRegExp('src/*.ts').test('src/a/b.ts'));
  assert.ok(globToRegExp('**/*.test.ts').test('src/x/y.test.ts'));
  assert.ok(!globToRegExp('**/*.test.ts').test('src/x/y.ts'));
});

test('globToRegExp: braces, ? and literal dots', () => {
  const re = globToRegExp('src/**/*.{ts,tsx}');
  assert.ok(re.test('src/a/b.tsx'));
  assert.ok(re.test('src/b.ts'));
  assert.ok(!re.test('src/b.css'));
  assert.ok(globToRegExp('a?.md').test('ab.md'));
  assert.ok(!globToRegExp('a.md').test('abmd'));
  assert.throws(() => globToRegExp('src/{a,b'), /Unclosed/);
});

const map = {
  always: ['rules/_core.md'],
  ignore: ['**/*.snap'],
  coverage: ['src/'],
  rules: [
    { id: 'routes', doc: 'rules/routes.md', paths: ['src/routes/**'], deep: ['docs/a.md'] },
    { id: 'svc', doc: 'rules/svc.md', paths: ['src/services/**', 'src/routes/v1/index.ts'] },
  ],
};

test('matchFiles groups files per rule, a file can hit several rules', () => {
  const r = matchFiles(map, [
    'src/routes/v1/index.ts',
    'src/services/A.ts',
    'README.md',
    'src/x.snap',
  ]);
  assert.deepEqual(r.always, ['rules/_core.md']);
  assert.deepEqual(
    r.rules.map(x => [x.id, x.files]),
    [
      ['routes', ['src/routes/v1/index.ts']],
      ['svc', ['src/routes/v1/index.ts', 'src/services/A.ts']],
    ]
  );
  assert.deepEqual(r.rules[0].deep, ['docs/a.md']);
  assert.deepEqual(r.unmatched, ['README.md']);
  assert.deepEqual(r.ignored, ['src/x.snap']);
});

test('deep docs with paths apply only when a matched file hits them', () => {
  const m = {
    rules: [
      {
        id: 'b',
        doc: 'rules/b.md',
        paths: ['src/b/**'],
        deep: ['docs/all.md', { doc: 'docs/gate.md', paths: ['src/b/gate/**'] }],
      },
    ],
  };
  assert.deepEqual(matchFiles(m, ['src/b/x.ts']).rules[0].deep, ['docs/all.md']);
  assert.deepEqual(matchFiles(m, ['src/b/gate/g.ts']).rules[0].deep, [
    'docs/all.md',
    'docs/gate.md',
  ]);
});

test('matchFiles with no files loads only the always docs', () => {
  const r = matchFiles(map, []);
  assert.deepEqual(r.rules, []);
  assert.deepEqual(r.unmatched, []);
});

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'cr-'));
  const skillDir = join(dir, 'skill');
  mkdirSync(join(skillDir, 'rules'), { recursive: true });
  for (const f of ['_core.md', 'routes.md', 'svc.md'])
    writeFileSync(join(skillDir, 'rules', f), '#');
  mkdirSync(join(dir, 'docs'));
  writeFileSync(join(dir, 'docs', 'a.md'), '#');
  return { skillDir, repoRoot: dir };
}

test('checkMap passes on a healthy map', () => {
  const { skillDir, repoRoot } = fixture();
  const errors = checkMap(map, {
    skillDir,
    repoRoot,
    trackedFiles: ['src/routes/r.ts', 'src/services/s.ts', 'README.md'],
  });
  assert.deepEqual(errors, []);
});

test('checkMap reports uncovered files, missing docs, orphan docs, duplicate ids', () => {
  const { skillDir, repoRoot } = fixture();
  writeFileSync(join(skillDir, 'rules', 'orphan.md'), '#');
  const bad = {
    ...map,
    rules: [
      ...map.rules,
      { id: 'svc', doc: 'rules/gone.md', paths: ['src/x/**'], deep: ['docs/missing.md'] },
    ],
  };
  const errors = checkMap(bad, { skillDir, repoRoot, trackedFiles: ['src/models/m.ts'] });
  assert.ok(errors.includes('duplicate rule id: svc'));
  assert.ok(errors.includes('missing rule doc: rules/gone.md'));
  assert.ok(errors.includes('rule svc: missing deep doc docs/missing.md'));
  assert.ok(errors.includes('rule doc not in map.json: rules/orphan.md'));
  assert.ok(errors.some(e => e.startsWith('no rule covers src/models/m.ts')));
});

test('siblingDir honours SIBLING_REPO_DIR', () => {
  const { repoRoot } = fixture();
  assert.equal(siblingDir(map, { SIBLING_REPO_DIR: repoRoot }), repoRoot);
  assert.equal(siblingDir(map, { SIBLING_REPO_DIR: join(repoRoot, 'nope') }), null);
  assert.equal(siblingDir({ ...map, sibling: undefined }, {}), null);
});
