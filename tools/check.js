// Runs all test files side by side. Without a failure it writes the script's fingerprint into tools/deploy.js, and only a script with that fingerprint is deployed.
// node tools/check.js   Used by the commit hook too: git config core.hooksPath .githooks
const fs = require('fs'), path = require('path'), { spawn } = require('child_process'), root = path.join(__dirname, '..'), { fingerprint } = require('./deploy.js');
const files = fs.readdirSync(path.join(root, 'test')).filter(f => f.endsWith('.test.js')), left = files.slice(), bad = []; let pass = 0, fail = 0;
const one = f => new Promise(done => { let out = ''; const p = spawn(process.execPath, ['--test', '--test-reporter=tap', path.join(root, 'test', f)], { cwd: root }); p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', code => { pass += +(/^# pass (\d+)/m.exec(out) || [0, 0])[1]; fail += +(/^# fail (\d+)/m.exec(out) || [0, 0])[1]; if (code) bad.push([f, out.split('\n').filter(l => /^\s*not ok|error:|expected:|actual:/.test(l)).slice(0, 14).join('\n')]); done(); }); });
(async () => {
  await Promise.all([...Array(6)].map(async () => { while (left.length) await one(left.shift()); }));
  for (const [f, why] of bad) console.log('FAILED ' + f + '\n' + why.slice(0, 1500));
  console.log('pass ' + pass + ', fail ' + fail); if (bad.length) process.exit(1);
  const file = path.join(__dirname, 'deploy.js'), d = fs.readFileSync(file, 'utf8'), n = d.replace(/const TESTED = '[^']*';/, "const TESTED = '" + fingerprint(fs.readFileSync(path.join(root, 'polarlogix-dispatch-advisor.user.js'), 'utf8')) + "';"); if (n !== d) fs.writeFileSync(file, n);
})();
