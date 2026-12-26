// 32 symbols, without the look-alikes l, o, 0 and 1: a byte maps to them with no bias.
const SYMBOLS = 'abcdefghijkmnpqrstuvwxyz23456789'
const GROUPS = /.{4}(?=.)/g

export function generatePassword(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12))
  return Array.from(bytes, (byte) => SYMBOLS.charAt(byte % SYMBOLS.length)).join('').replace(GROUPS, '$&-')
}
