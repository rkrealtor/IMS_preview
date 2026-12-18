// Loads src modules into a Node global context for testing.
const fs = require('fs'), path = require('path'), vm = require('vm');
module.exports = function load(...names) {
  for (const n of names) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'src', n), 'utf8'), { filename: n });
  return globalThis.PIM;
};
