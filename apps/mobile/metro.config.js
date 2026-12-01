// Learn more https://docs.expo.dev/guides/customizing-metro
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

// Test files live next to the screens they test (including inside app/), but
// Expo Router treats every file in app/ as a route. Keep them out of the bundle.
const testFiles = /.*\.test\.[jt]sx?$/;
const existing = config.resolver.blockList;
config.resolver.blockList = existing
  ? [].concat(existing, testFiles)
  : testFiles;

module.exports = config;
