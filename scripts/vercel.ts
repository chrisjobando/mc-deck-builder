import { readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { join, sep, win32 } from 'node:path';

import type { Adapter } from '@sveltejs/kit';

export function finalizeWindowsFunctions(functions: string, project: string, entry: string) {
  // adapter-vercel 7.0.5 prefixes the already absolute trace ancestor with the drive root.
  const doubledRoot = win32.parse(project).root + project;
  const brokenHandler = win32.relative(doubledRoot, entry);
  const bundledHandler = win32.relative(project, entry).replaceAll('\\', '/');

  const bundles = new Set<string>();
  const links: string[] = [];

  // Include dotted routes, but never descend into a bundle's dependencies or its aliases.
  function collect(dir: string) {
    for (const item of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, item.name);
      if (item.name.endsWith('.func')) {
        if (item.isDirectory()) bundles.add(realpathSync(path));
        else links.push(path);
      } else if (item.isDirectory()) collect(path);
    }
  }

  collect(functions);
  if (!bundles.size) throw new Error(`No Vercel function bundles in ${functions}`);

  for (const link of links) {
    if (
      !statSync(link, { throwIfNoEntry: false })?.isDirectory() ||
      !bundles.has(realpathSync(link))
    ) {
      throw new Error(`Invalid Vercel function link: ${link}`);
    }
  }

  for (const dir of bundles) {
    const file = join(dir, '.vc-config.json');
    const config: { handler?: unknown } | null = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof config?.handler !== 'string') throw new Error(`Missing Vercel handler in ${file}`);
    const handler =
      config.handler === brokenHandler ? bundledHandler : config.handler.replaceAll('\\', '/');
    const target = join(dir, handler);
    if (
      win32.parse(handler).root ||
      handler.split('/').includes('..') ||
      !statSync(target, { throwIfNoEntry: false })?.isFile() ||
      !realpathSync(target).startsWith(dir + sep)
    ) {
      throw new Error(`Invalid Vercel handler in ${file}: ${handler}`);
    }
    if (handler !== config.handler) {
      writeFileSync(file, JSON.stringify({ ...config, handler }, null, '\t'));
    }
  }
}

export function withWindowsHandlers(adapter: Adapter): Adapter {
  if (process.platform !== 'win32') return adapter;
  return {
    ...adapter,
    async adapt(builder) {
      await adapter.adapt(builder);
      finalizeWindowsFunctions(
        join('.vercel', 'output', 'functions'),
        process.cwd(),
        builder.getBuildDirectory('vercel-tmp/index.js')
      );
    },
  };
}
