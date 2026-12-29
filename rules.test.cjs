// Node runner for the original JavaScriptCore tests.
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=['rules.js','rules.test.js'].map(file=>fs.readFileSync(path.join(__dirname,file),'utf8')).join('\n');
for(let n=2;n<=6;n++)vm.runInNewContext(source,{arguments:[n,3],print:console.log});
