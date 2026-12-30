const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const cryptoPackageRoot = path.resolve(projectRoot, "../packages/crypto");

const config = getDefaultConfig(projectRoot);
config.watchFolders = [cryptoPackageRoot];
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(projectRoot, "../node_modules"),
];
config.resolver.extraNodeModules = {
  "@demo-id/crypto": cryptoPackageRoot,
};

module.exports = config;
