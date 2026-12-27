import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { expect, it, onTestFinished } from 'vitest';

import { finalizeWindowsFunctions } from '../../scripts/vercel';

const broken = String.raw`..\..\..\work\mc deck\.svelte-kit\vercel-tmp\index.js`;
const entry = '.svelte-kit/vercel-tmp/index.js';
const project = String.raw`C:\work\mc deck`;

function fixture(handler: string) {
  const functions = mkdtempSync(join(tmpdir(), 'mc-vercel-'));
  onTestFinished(() => rmSync(functions, { recursive: true, force: true }));
  const bundle = join(functions, '![-]', 'catchall.func');
  const file = join(bundle, '.vc-config.json');
  mkdirSync(join(bundle, '.svelte-kit', 'vercel-tmp'), { recursive: true });
  writeFileSync(file, JSON.stringify({ handler, runtime: 'nodejs24.x' }));
  const finalize = () => finalizeWindowsFunctions(functions, project, `${project}/${entry}`);
  return { bundle, file, finalize, functions };
}

it('points the Windows Vercel manifest at the packed entry without altering other metadata', () => {
  const { bundle, file, finalize, functions } = fixture(broken);
  writeFileSync(join(bundle, entry), 'export default {}');
  symlinkSync(bundle, join(functions, 'index.func'), 'junction');
  finalize();
  expect(JSON.parse(readFileSync(file, 'utf8'))).toEqual({ handler: entry, runtime: 'nodejs24.x' });
});

it('leaves an already valid custom handler untouched', () => {
  const { bundle, file, finalize } = fixture('custom.js');
  writeFileSync(join(bundle, 'custom.js'), 'export default {}');
  const original = readFileSync(file, 'utf8');
  finalize();
  expect(readFileSync(file, 'utf8')).toBe(original);
});

it('rejects a missing entry rather than writing a successful-looking manifest', () => {
  const { file, finalize } = fixture(broken);
  expect(finalize).toThrow('Invalid Vercel handler');
  expect(JSON.parse(readFileSync(file, 'utf8')).handler).toBe(broken);
});

it('does not redirect unrelated invalid handlers to an existing entry', () => {
  const { bundle, finalize } = fixture('..\\wrong.js');
  writeFileSync(join(bundle, entry), 'export default {}');
  expect(finalize).toThrow('Invalid Vercel handler');
});

it('rejects an existing handler reached through a link outside the function', () => {
  const { bundle, finalize, functions } = fixture('linked/index.js');
  const outside = join(functions, 'shared');
  mkdirSync(outside);
  writeFileSync(join(outside, 'index.js'), 'export default {}');
  symlinkSync(outside, join(bundle, 'linked'), 'junction');
  expect(finalize).toThrow('Invalid Vercel handler');
});

it('checks links under dotted routes against the physical function bundles', () => {
  const { bundle, finalize, functions } = fixture(broken);
  writeFileSync(join(bundle, entry), 'export default {}');
  const route = join(functions, '.well-known');
  mkdirSync(route);
  symlinkSync(join(bundle, '.svelte-kit'), join(route, 'example.func'), 'junction');
  expect(finalize).toThrow('Invalid Vercel function link');
});
