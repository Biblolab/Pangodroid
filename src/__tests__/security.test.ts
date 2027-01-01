import {
  BASE_LOCKOUT_MS,
  MAX_PIN_ATTEMPTS,
  clearLockout,
  hashPin,
  isHashedPin,
  isLockedOut,
  normalizeLockout,
  registerFailedAttempt,
  sha256Hex,
  verifyPin,
} from '../utils/pinSecurity';

declare const process: { exit(code: number): never };
let failures = 0;
function check(name: string, cond: boolean, extra?: unknown) {
  if (cond) console.log(`  ok - ${name}`);
  else {
    failures++;
    console.log(`  FAIL - ${name}`, extra ?? '');
  }
}

check('sha256 abc', sha256Hex('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
check('sha256 empty', sha256Hex('') === 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');

const hashed = hashPin('1234');
check('hash has prefix', isHashedPin(hashed) && hashed.startsWith('sha256$'));
check('correct pin verifies', verifyPin('1234', hashed));
check('wrong pin rejected', !verifyPin('4321', hashed));
check('same pin gets different salt', hashPin('1234') !== hashed);
check('legacy plaintext is detected', !isHashedPin('1234') && verifyPin('1234', '1234') && !verifyPin('0000', '1234'));

let state = clearLockout();
for (let i = 1; i < MAX_PIN_ATTEMPTS; i++) {
  state = registerFailedAttempt(state, 1000);
  check(`attempt ${i} not locked`, !isLockedOut(state, 1000));
}
state = registerFailedAttempt(state, 1000);
check('attempt 5 locks out', isLockedOut(state, 1000) && state.until === 1000 + BASE_LOCKOUT_MS);
check('lockout expires', !isLockedOut(state, 1000 + BASE_LOCKOUT_MS + 1));
const after = normalizeLockout(state, 1000 + BASE_LOCKOUT_MS + 1);
check('after expiry attempts reset', after.failed === 0 && after.until === 0);
const cleared = clearLockout();
check('clear lockout resets', cleared.failed === 0 && cleared.until === 0);

console.log(failures === 0 ? '\nALL SECURITY TESTS PASSED' : `\n${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);
