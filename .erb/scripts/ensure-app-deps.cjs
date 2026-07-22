/**
 * beforePack hook for electron-builder.
 *
 * With pnpm's node-linker=hoisted, dependencies declared in
 * release/app/package.json get hoisted to the workspace root
 * node_modules/ instead of release/app/node_modules/.
 * electron-builder only packages release/app/node_modules/,
 * so transitive deps like detect-libc, node-fetch, zod end up
 * missing from the asar.
 *
 * This script runs `npm install --production` in release/app/
 * to create a complete, flat node_modules/ before packaging,
 * then removes dev-only artifacts that shouldn't ship.
 */
const { execSync } = require('child_process')
const path = require('path')
const fs = require('fs')

exports.default = async function ensureAppDeps(context) {
  const appDir = path.join(__dirname, '..', '..', 'release', 'app')
  const nodeModulesDir = path.join(appDir, 'node_modules')

  // Remove pnpm's incomplete hoisted node_modules if it exists
  if (fs.existsSync(nodeModulesDir)) {
    fs.rmSync(nodeModulesDir, { recursive: true, force: true })
  }

  console.log('[ensure-app-deps] Installing production dependencies in release/app/ ...')
  execSync('npm install --production --ignore-scripts', {
    cwd: appDir,
    stdio: 'inherit',
    env: { ...process.env, npm_config_registry: 'https://registry.npmmirror.com' },
  })

  // Remove type-only packages that are not needed at runtime.
  // @anthropic-ai/sandbox-runtime incorrectly lists @types/lodash-es
  // in production dependencies, pulling in @types/* and undici-types.
  const packagesToRemove = ['@types', 'undici-types']
  for (const pkg of packagesToRemove) {
    const pkgPath = path.join(nodeModulesDir, pkg)
    if (fs.existsSync(pkgPath)) {
      fs.rmSync(pkgPath, { recursive: true, force: true })
      console.log(`[ensure-app-deps] Removed dev-only package: ${pkg}`)
    }
  }

  // Static guard: the packaged app must not require any runtime dependency that
  // isn't declared in release/app/package.json (pure-JS deps are bundled into
  // dist/main/main.js; only declared externals ship as node_modules). String
  // literals containing 'require("...")' (e.g. ajv codegen output) are excluded.
  const mainBundle = path.join(appDir, 'dist', 'main', 'main.js')
  const bundleSource = fs.readFileSync(mainBundle, 'utf8')
  const BUILTINS = new Set([
    'assert', 'buffer', 'child_process', 'constants', 'crypto', 'events', 'fs', 'http', 'https', 'net', 'os',
    'path', 'punycode', 'process', 'stream', 'string_decoder', 'tty', 'url', 'util', 'worker_threads', 'zlib',
  ])
  // Optional deps that upstream code requires behind try/catch.
  const KNOWN_OPTIONAL = new Set(['encoding', 'puppeteer'])
  const declared = new Set(Object.keys(require(path.join(appDir, 'package.json')).dependencies || {}))
  const externals = new Set()
  const requirePattern = /require\(["']([^"'.][^"']*)["']\)/g
  for (const match of bundleSource.matchAll(requirePattern)) {
    const name = match[1]
    if (name.startsWith('node:') || name === 'electron' || BUILTINS.has(name)) {
      continue
    }
    // Skip matches embedded in string literals (e.g. l.code='require("...")').
    const before = bundleSource.slice(Math.max(0, match.index - 3), match.index)
    if (before.endsWith("='") || before.endsWith('="') || before.endsWith('`')) {
      continue
    }
    externals.add(name)
  }
  const missing = [...externals].filter(
    (name) =>
      ![...declared].some((dep) => name === dep || name.startsWith(`${dep}/`)) && !KNOWN_OPTIONAL.has(name)
  )
  if (missing.length > 0) {
    throw new Error(
      `[ensure-app-deps] Packaged main bundle requires undeclared dependencies: ${missing.join(', ')}. ` +
        `Bundle them or declare them in release/app/package.json.`
    )
  }
  console.log('[ensure-app-deps] External dependency check passed.')

  console.log('[ensure-app-deps] Done.')
}
