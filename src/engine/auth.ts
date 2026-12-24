// 账号、权限与操作审计（演示环境：数据保存在浏览器 localStorage；口令 SHA-256 哈希存储，不明文保存）
export type Role = '超级管理员' | '管理员' | '普通操作员';

export interface User {
  username: string;
  password: string; // SHA-256 哈希（64位hex），不再保存明文口令
  role: Role;
  status: '正常' | '冻结';
  lastLogin: string;
}

export interface AuditRec {
  t: string;
  user: string;
  role: string;
  action: string;
  detail: string;
}

const USERS_KEY = 'ld_users_v3';
const SESSION_KEY = 'ld_session_v3';
const AUDIT_KEY = 'ld_audit_v1';
const LOCK_KEY = 'ld_login_lock';
const SESSION_TTL = 8 * 3600 * 1000; // 会话8小时过期
const MAX_FAIL = 5;
const LOCK_SPAN = 5 * 60 * 1000; // 连续5次失败锁定5分钟

/* ---------- SHA-256 同步实现（用于口令哈希，避免明文落盘） ---------- */
export function hashPassword(text: string): string {
  const K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ];
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array((((bytes.length + 8) >> 6) + 1) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(padded.length - 4, bitLen >>> 0);
  dv.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Uint32Array(64);
  const rotr = (x: number, n: number) => (x >>> n) | (x << (32 - n));
  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }
  return H.map((x) => x.toString(16).padStart(8, '0')).join('');
}

const DEFAULT_USERS: User[] = [
  { username: 'admin', password: '240be518fabd2724ddb6f04eeb1da5967448d7e831c08c8fa822809f74c720a9', role: '超级管理员', status: '正常', lastLogin: '—' },
  { username: 'manager', password: '866485796cfa8d7c0cf7111640205b83076433547577511d81f8030ae99ecea5', role: '管理员', status: '正常', lastLogin: '—' },
  { username: 'operator', password: '6a3ef924cb19135103c1e5697a04a926209911a8cd45734773fac25454e691a0', role: '普通操作员', status: '正常', lastLogin: '—' },
  { username: 'diaodu01', password: '3c1fe5dde30a83604c286be2ab6c6e0fe210b34b0381bee5d3fc1c718b8fac8a', role: '普通操作员', status: '冻结', lastLogin: '—' },
];

export function loadUsers(): User[] {
  try {
    const raw = localStorage.getItem(USERS_KEY);
    if (raw) {
      const users = JSON.parse(raw) as User[];
      // 旧版明文口令自动迁移为哈希存储
      let migrated = false;
      users.forEach((u) => {
        if (u.password && u.password.length !== 64) {
          u.password = hashPassword(u.password);
          migrated = true;
        }
      });
      if (migrated) localStorage.setItem(USERS_KEY, JSON.stringify(users));
      return users;
    }
  } catch {
    /* ignore */
  }
  localStorage.setItem(USERS_KEY, JSON.stringify(DEFAULT_USERS));
  return DEFAULT_USERS.map((u) => ({ ...u }));
}

export function saveUsers(users: User[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

/* ---------- 操作审计 ---------- */
function nowStr() {
  return new Date().toLocaleString('zh-CN', { hour12: false }).replaceAll('/', '-');
}

export function audit(action: string, detail: string, userOverride?: { username: string; role: string }) {
  try {
    const u = userOverride ?? getSession();
    const rec: AuditRec = {
      t: nowStr(),
      user: u?.username ?? '匿名',
      role: (u as User | null)?.role ?? (userOverride?.role ?? '—'),
      action,
      detail,
    };
    const list = loadAudit();
    list.unshift(rec);
    localStorage.setItem(AUDIT_KEY, JSON.stringify(list.slice(0, 500)));
  } catch {
    /* ignore */
  }
}

export function loadAudit(): AuditRec[] {
  try {
    const raw = localStorage.getItem(AUDIT_KEY);
    if (raw) return JSON.parse(raw);
  } catch {
    /* ignore */
  }
  return [];
}

/* ---------- 会话（8小时过期） ---------- */
export function getSession(): User | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const { username, ts } = JSON.parse(raw);
    if (!ts || Date.now() - ts > SESSION_TTL) {
      localStorage.removeItem(SESSION_KEY);
      return null;
    }
    const u = loadUsers().find((x) => x.username === username);
    return u && u.status === '正常' ? u : null;
  } catch {
    return null;
  }
}

export function sessionRemainHours(): number {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return 0;
    const { ts } = JSON.parse(raw);
    return Math.max(0, Math.round(((SESSION_TTL - (Date.now() - ts)) / 3600000) * 10) / 10);
  } catch {
    return 0;
  }
}

/* ---------- 登录（失败锁定 + 审计） ---------- */
export function login(username: string, password: string): { ok: boolean; msg: string; user?: User } {
  let lock = { count: 0, until: 0 };
  try {
    const raw = localStorage.getItem(LOCK_KEY);
    if (raw) lock = JSON.parse(raw);
  } catch {
    /* ignore */
  }
  if (lock.until > Date.now()) {
    const mins = Math.ceil((lock.until - Date.now()) / 60000);
    return { ok: false, msg: `连续失败次数过多，账号已临时锁定，请 ${mins} 分钟后重试` };
  }
  const users = loadUsers();
  const u = users.find((x) => x.username === username);
  const fail = (msg: string) => {
    lock.count += 1;
    if (lock.count >= MAX_FAIL) {
      lock.until = Date.now() + LOCK_SPAN;
      lock.count = 0;
      msg += '；已连续失败5次，临时锁定5分钟';
    }
    localStorage.setItem(LOCK_KEY, JSON.stringify(lock));
    audit('登录失败', `${username}：${msg}`, { username, role: '—' });
    return { ok: false, msg };
  };
  if (!u) return fail('用户不存在，请检查用户名');
  if (u.status === '冻结') return fail('账号已冻结，请联系超级管理员解冻');
  if (u.password !== hashPassword(password)) return fail('密码错误，请重新输入');
  localStorage.setItem(LOCK_KEY, JSON.stringify({ count: 0, until: 0 }));
  u.lastLogin = nowStr();
  saveUsers(users);
  localStorage.setItem(SESSION_KEY, JSON.stringify({ username, ts: Date.now() }));
  audit('登录成功', `${u.username}（${u.role}）登录系统`, { username: u.username, role: u.role });
  return { ok: true, msg: '登录成功', user: u };
}

export function logout() {
  audit('退出登录', '用户主动退出');
  localStorage.removeItem(SESSION_KEY);
}

// 权限：管理后台与操作类（闸门/机组/工况）需管理员及以上；后台管理仅超级管理员；普通操作员仅监控大屏
export function canOperate(u: User | null) {
  return !!u && (u.role === '超级管理员' || u.role === '管理员');
}
export function canManage(u: User | null) {
  return !!u && u.role === '超级管理员';
}
