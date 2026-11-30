/** @type {import('@stryker-mutator/api/core').PartialStrykerOptions} */
export default {
  mutate: ['src/**/*.js'],
  testRunner: 'muir-siryn-node-test',
  appendPlugins: ['@muirjs/siryn-node-test'],
  muirSirynNodeTest: { testFiles: ['test/**/*.test.js'] },
  incremental: true,
  reporters: ['clear-text', 'progress'],
};
