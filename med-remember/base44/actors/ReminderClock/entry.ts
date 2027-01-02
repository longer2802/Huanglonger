import { Actor, ActorError } from 'base44:runtime/actors';

// 每位使用者一個定時器房間（rc-<userId>）。伺服器端呼叫 arm() 設定下一次醒來時間；
// 醒來時以一次性 nonce 呼叫 App 的 /api/public-routes/tick，由該路由回頭呼叫 verify() 確認來源。
const ORIGIN_RE = /^https:\/\/[a-z0-9.-]+$/i;

export default class ReminderClock extends Actor {
  static callable = ['arm', 'verify', 'status'];

  async arm(args, { identity }) {
    if (identity.type !== 'service') throw new ActorError(403, 'service only');
    const at = Number(args && args.at);
    if (!Number.isFinite(at)) throw new ActorError(400, 'bad time');
    const origin = String((args && args.origin) || '');
    if (ORIGIN_RE.test(origin)) await this.storage.put('origin', origin);
    const room = String((args && args.room) || '');
    if (/^rc-[A-Za-z0-9_-]{6,64}$/.test(room)) await this.storage.put('room', room);
    const when = Math.max(Date.now() + 15000, at);
    await this.schedule('tick', when);
    await this.storage.put('next', when);
    return { at: when };
  }

  async verify(args, { identity }) {
    if (identity.type !== 'service') throw new ActorError(403, 'service only');
    const saved = await this.storage.get('nonce');
    const ok = !!saved && saved.value === String((args && args.nonce) || '') && saved.exp > Date.now();
    if (ok) await this.storage.delete('nonce');
    return { valid: ok };
  }

  async status(_args, { identity }) {
    if (identity.type !== 'service') throw new ActorError(403, 'service only');
    return { next: (await this.storage.get('next')) || null, last: (await this.storage.get('last')) || null };
  }

  async handleWake(key) {
    if (key !== 'tick') return;
    const origin = await this.storage.get('origin');
    if (!origin) return;
    const nonce = crypto.randomUUID() + crypto.randomUUID();
    await this.storage.put('nonce', { value: nonce, exp: Date.now() + 60000 });
    let ok = false;
    let status = 0;
    try {
      const res = await fetch(origin + '/api/public-routes/tick', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ room: (await this.storage.get('room')) || '', nonce }),
      });
      status = res.status;
      ok = res.ok;
    } catch (e) {
      status = -1;
    }
    await this.storage.put('last', { at: Date.now(), status });
    // 失敗時 3 分鐘後重試；成功時由 tick 路由重新 arm 下一次時間
    if (!ok) await this.schedule('tick', Date.now() + 3 * 60000);
  }

  async handleConnect(conn) {
    conn.reject(4003, 'no connections');
  }
}
