const { readFileSync, writeFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { dirname, join } = require('node:path');

// React Native 0.85.3 references a Foojay resolver incompatible with Gradle 9.
// Use the resolver version adopted upstream in React Native 0.86.
const fromReactNative = createRequire(require.resolve('react-native/package.json'));
const gradlePlugin = dirname(fromReactNative.resolve('@react-native/gradle-plugin/package.json'));
const settingsPath = join(gradlePlugin, 'settings.gradle.kts');
const settings = readFileSync(settingsPath, 'utf8');
const fixed = settings.replace(
  'id("org.gradle.toolchains.foojay-resolver-convention").version("0.5.0")',
  'id("org.gradle.toolchains.foojay-resolver-convention").version("1.0.0")',
);
if (fixed !== settings) writeFileSync(settingsPath, fixed);
