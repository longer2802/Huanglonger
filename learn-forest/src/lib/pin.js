// 家長 PIN 只存雜湊值；這是介面上的保護，不是安全邊界（同一帳號仍可讀取自己的資料）。
export async function hashPin(pin, userId) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`learn-forest:${userId}:${pin}`))
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
}
export const userField = (user, k) => user?.[k] ?? user?.data?.[k]
