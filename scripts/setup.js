import { existsSync, writeFileSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';

if (existsSync('.env')) {
  console.error('An .env file already exists. Back it up before running setup again; keep NIX_DATA_KEY to retain encrypted history.');
  process.exit(1);
}
async function secret(prompt) {
  stdout.write(prompt);
  if (!stdin.isTTY) {
    const rl = createInterface({ input: stdin, output: stdout, terminal: false });
    const value = await rl.question(''); rl.close(); return value;
  }
  stdin.setRawMode(true); stdin.resume(); stdin.setEncoding('utf8');
  return new Promise(resolve => {
    let value = '';
    const handler = ch => {
      if (ch === '\u0003') process.exit(130);
      if (ch === '\r' || ch === '\n') {
        stdin.off('data', handler); stdin.setRawMode(false); stdin.pause();
        stdout.write('\n'); resolve(value);
      } else if (ch === '\u007f') value = value.slice(0,-1);
      else value += ch;
    };
    stdin.on('data', handler);
  });
}
const password = await secret('Choose a new private password (12+ characters): ');
if (password.length < 12) { console.error('Choose a longer password.'); process.exit(1); }
const repeat = await secret('Confirm password: ');
if (password !== repeat) { console.error('Passwords differ.'); process.exit(1); }
const salt = randomBytes(32).toString('hex');
const hash = scryptSync(password,salt,64).toString('hex');
writeFileSync('.env', `PORT=3000\nHOST=127.0.0.1\nPUBLIC_ORIGIN=http://localhost:3000\nNIX_PASSWORD_HASH=${salt}:${hash}\nNIX_DATA_KEY=${randomBytes(32).toString('hex')}\nNIX_MODEL=gemini-3.5-flash-lite\nTAVILY_API_KEY=\nGOOGLE_CLIENT_ID=\nGOOGLE_CLIENT_SECRET=\n`, {mode:0o600,flag:'wx'});
console.log('Private configuration created. Run npm start.');
