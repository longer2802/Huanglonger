// 6 碼邀請碼：去掉容易看錯的 0/O、1/I/L
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'

export function newInviteCode(rand: (n: number) => number = cryptoRand): string {
  let s = ''
  for (let i = 0; i < 6; i++) s += ALPHABET[rand(ALPHABET.length)]
  return s
}

function cryptoRand(n: number): number {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0] % n
}

/** 使用者輸入的碼：去空白與符號、轉大寫 */
export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
}

export function isValidCode(code: string): boolean {
  return code.length === 6 && [...code].every((c) => ALPHABET.includes(c))
}

export const inviteLink = (origin: string, code: string) => `${origin}/?join=${code}`
