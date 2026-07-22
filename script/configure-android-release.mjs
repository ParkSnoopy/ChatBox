import fs from 'node:fs/promises'

const buildGradlePath = process.argv[2] ?? 'android/app/build.gradle'
const packageJsonPath = process.argv[3] ?? 'release/app/package.json'
const androidBlockStart = 'android {\n'
const abiSplitConfiguration = `android {
    splits {
        abi {
            enable true
            reset()
            include "armeabi-v7a", "arm64-v8a"
            universalApk false
        }
    }
`

function replaceExactlyOnce(source, oldValue, newValue) {
  const occurrenceCount = source.split(oldValue).length - 1
  if (occurrenceCount !== 1) {
    throw new Error(`Expected exactly one ${JSON.stringify(oldValue)} in ${buildGradlePath}, found ${occurrenceCount}`)
  }
  return source.replace(oldValue, newValue)
}

const [buildGradle, packageJson] = await Promise.all([
  fs.readFile(buildGradlePath, 'utf8'),
  fs.readFile(packageJsonPath, 'utf8').then(JSON.parse),
])
const versionMatch = /^(\d+)\.(\d+)\.(\d+)$/.exec(packageJson.version)

if (!versionMatch) {
  throw new Error(`Expected a three-part numeric version in ${packageJsonPath}, found ${packageJson.version}`)
}

const versionParts = versionMatch.slice(1).map(Number)
if (versionParts.some((part) => part > 999)) {
  throw new Error(`Version components must not exceed 999: ${packageJson.version}`)
}

const versionCode = versionParts[0] * 1_000_000 + versionParts[1] * 1_000 + versionParts[2]
if (versionCode < 1) {
  throw new Error(`Android version code must be positive: ${versionCode}`)
}
if (versionCode > 2_100_000_000) {
  throw new Error(`Android version code exceeds the supported maximum: ${versionCode}`)
}

let configuredBuildGradle = replaceExactlyOnce(buildGradle, androidBlockStart, abiSplitConfiguration)
configuredBuildGradle = replaceExactlyOnce(configuredBuildGradle, '        versionCode 1', `        versionCode ${versionCode}`)
configuredBuildGradle = replaceExactlyOnce(
  configuredBuildGradle,
  '        versionName "1.0"',
  `        versionName "${packageJson.version}"`
)

await fs.writeFile(buildGradlePath, configuredBuildGradle)
console.log(`Configured Android ${packageJson.version} (${versionCode}) with per-ABI APK outputs`)
