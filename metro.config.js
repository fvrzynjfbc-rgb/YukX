const { getDefaultConfig } = require('expo/metro-config');
const exclusionList = require('metro-config/src/defaults/exclusionList');

const config = getDefaultConfig(__dirname);

// Android/Gradle chiqindilarni bundler resolveridan chiqarish (tezroq va Windows’da kamroq chalkashlik)
config.resolver.blockList = exclusionList([
  /[/\\]android[/\\]\.gradle[/\\].*/,
  /[/\\]android[/\\]build[/\\].*/,
  /[/\\]android[/\\]app[/\\]build[/\\].*/,
  /[/\\]\.gradle-local[/\\].*/,
]);

module.exports = config;
