// 泸定水电站 · 内置演示数据引擎
// 单例仿真：每 1s（真实时间）推进 1min（仿真时间），驱动大屏与后台全部模块联动。

// 系统基础参数（后台「系统设置」可修改，实时生效并持久化到 localStorage）
export const CONST = {
  NORMAL: 1378, // 正常蓄水位
  DEAD: 1375, // 死水位
  WARN: 1379.2, // 预警水位
  DANGER: 1380.5, // 危险水位
  MIN_RELEASE: 150, // 下游最小放水流量 m³/s
  MAX_STEP: 0.5, // 单次闸位调整步长 m
  VIB_ZONE: 0.3, // 小开度振动区阈值
  UNIT_RATED: 230, // 单机容量 MW
  MAX_GEN_FLOW: 1650, // 最大发电引用流量 m³/s
  SURFACE: 3.2e6, // 库区水面面积 m²（用于水位演算）
};

const CFG_KEY = 'ld_cfg_v3';
(function loadCfg() {
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (raw) Object.assign(CONST, JSON.parse(raw));
  } catch {
    /* ignore */
  }
})();
export function saveCfg() {
  localStorage.setItem(CFG_KEY, JSON.stringify(CONST));
}

export type GateMode = 'level' | 'power' | 'minchange' | 'minops' | 'balance';
export const MODE_LABEL: Record<GateMode, string> = {
  level: '水位稳定',
  power: '发电量最大',
  minchange: '下泄变幅最小',
  minops: '操作次数最少',
  balance: '闸门流量均衡',
};
export const MODE_DESC: Record<GateMode, string> = {
  level: '出入库平衡，维持库水位不变',
  power: '非预警水位下关闭泄洪，来水全部发电',
  minchange: '限制下游流量小时变幅',
  minops: '偏差带内不操作，减少启闭次数',
  balance: '多孔对称均衡泄流，减小闸墩振动',
};

export interface Gate {
  id: 1 | 2 | 3;
  name: string;
  side: string;
  type: string;
  width: number; // 孔口宽 m
  height: number; // 孔口高 m
  sill: number; // 底板高程 m
  mu: number; // 流量系数
  opening: number; // 当前开度 m
  recommended: number; // AI 推荐开度 m
  flow: number; // 过闸流量 m³/s
  vibration: number; // 闸墩振动 μm
  maxOpening: number;
}

export interface Unit {
  id: number;
  on: boolean;
  power: number; // MW
  flow: number; // m³/s
  eta: number; // 效率
}

export interface Alarm {
  id: number;
  time: string;
  level: '预警' | '告警' | '信息';
  text: string;
}

export interface HistPoint {
  t: number;
  level: number;
  inflow: number;
  outflow: number;
  rain: number;
}

export interface ForecastHour {
  t: number;
  q: number;
  lo: number;
  hi: number;
  rain: number;
}
export interface ForecastDay {
  date: string;
  rain: number;
  q: number;
  lo: number;
  hi: number;
}

export interface WeatherHour {
  t: number;
  step: 1 | 3 | 6;
  rain: number;
  temp: number;
  humidity: number;
  wind: number;
  cloud: number;
  solar: number;
  source: string; // 数据来源类别：机构预报 / 趋势外推（程序生成）
}
export interface WeatherDay {
  date: string;
  tMax: number;
  tMin: number;
  rain: number;
  cloud: number;
  wind: number;
  // 墨迹风格扩展字段
  phenDay: string; // 白天天气现象
  phenNight: string; // 夜间天气现象
  pop: number; // 降水概率 %
  windDir: string; // 风向
  windLevel: string; // 风力等级
  aqi: number;
  aqiText: string;
  humidity: number;
  sunrise: string;
  sunset: string;
  confidence: '高' | '中' | '低'; // 中长期预报可信度
  source: string; // 数据来源：智能网格预报 / 统计推算（气候趋势）
}

// 流域网格化气象实况（9×9km 格点 + 既有雨量站联动）
export interface WeatherGridCell {
  id: string;
  name: string;
  lon: number;
  lat: number;
  area: number; // 格点代表面积 km²（面雨量加权）
  rain: number; // 当日累计雨量 mm（动态实测口径）
  temp: number;
  humidity: number;
  wind: number;
  cloud: number;
  solar: number; // 辐照 W/m²（估算值，界面单独标注）
  station: string; // 关联既有雨量站
  kind: '格点实况' | '雨量站实测';
  updatedAt: string;
}

export interface EvalRow {
  at: string;
  target: string;
  rmse: number;
  mape: number;
  pass: number;
  samples: number;
}

export interface DecisionLog {
  at: string;
  mode: string;
  text: string;
}

// 来水预测模型元信息（如实标注实际算法，不再使用未经证实的深度学习标识）
export const MODEL_META = {
  name: 'LD-RF v2.5',
  algo: '统计组合模型：起报流量自回归 + 趋势退水 + 周期项 + 降雨滞后汇流',
  branch: '统计组合模型（生产运行分支）',
  note: '本版本实际运行算法为统计组合模型；LSTM+XGBoost 残差校正模型处于研发验证阶段，未投入生产运行，不作为本版本标识。',
};

// 模型参数集（真实取自预测公式，标注率定状态）
export const FORECAST_PARAMS = [
  { key: 'trend', name: '趋势退水系数', value: '-3.2', unit: 'm³/(s·h)', basis: '演示默认值·待实测率定', desc: '无雨期起报流量逐时退水斜率' },
  { key: 'rainGain', name: '降雨汇流增益', value: '26', unit: 'm³/(s·mm)', basis: '经验值·待率定', desc: '单位雨量产生的入库流量增量' },
  { key: 'lag', name: '汇流滞后时间', value: '6', unit: 'h', basis: '经验值·待率定', desc: '降雨至入库的汇流时滞（min(1,h/6) 渐进）' },
  { key: 'periodAmp', name: '周期项振幅', value: '18', unit: 'm³/s', basis: '历史序列拟合·演示默认', desc: '日内周期波动 sin(h/3.1)，周期约19.5h' },
  { key: 'base10d', name: '10天基流基准', value: '1240', unit: 'm³/s', basis: '历史同期均值·演示默认', desc: '10天逐日预测基流起点' },
  { key: 'trend10d', name: '10天趋势项', value: '78', unit: 'm³/(s·d)', basis: '经验值·待率定', desc: '逐日趋势递增（汛期退水期取负）' },
  { key: 'lagW', name: '降雨滞后权重', value: '0.52/0.28/0.13/0.07', unit: '—', basis: '经验分配·待率定', desc: '0~3天降雨-径流滞后分配权重' },
  { key: 'ci24', name: '24h置信区间宽度', value: '58+8.6·h', unit: 'm³/s', basis: '误差统计·演示默认', desc: '随时距扩大的不确定度' },
  { key: 'ci10d', name: '10天置信区间宽度', value: '130×1.34^i', unit: 'm³/s', basis: '误差统计·演示默认', desc: '随预见期指数扩大' },
];

// 计算过程跟踪记录
export interface ForecastRun {
  at: string;
  trigger: string;
  branch: string;
  input: string;
  avg24: number;
}

export interface DispatchHour {
  label: string;
  inflow: number;
  genFlow: number;
  spill: number;
  level: number;
  power: number;
}
export interface DispatchDay {
  date: string;
  inflow: number;
  genFlow: number;
  spill: number;
  power: number;
  energy: number; // 万kWh
  endLevel: number;
}

// ---------- 数据库模块 ----------
export interface DbMetric {
  label: string;
  value: string;
  sub: string;
  color: string;
  spark: number[];
}
export interface DbTable {
  name: string;
  comment: string;
  rows: number;
  size: string;
  growth: string; // 日增量
  retention: string; // 保留策略
  partition: string;
  status: '正常' | '归档中';
}
export interface DbBackup {
  id: string;
  at: string;
  type: '全量' | '增量';
  size: string;
  duration: string;
  status: '成功' | '成功';
  operator: string;
}
export interface DbSlowQuery {
  at: string;
  sql: string;
  cost: number; // ms
  rows: number;
  source: string;
}
export interface DbConn {
  name: string;
  role: '主库' | '只读副本';
  addr: string;
  tps: number;
  qps: number;
  conns: number;
  maxConns: number;
  latency: number; // ms
  lag: string;
  status: '运行中' | '运行中';
}

// ---------- 大模型决策模块 ----------
export interface LlmMsg {
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
  refs?: { label: string; value: string }[];
  actions?: { label: string; run: 'applyRecommendation' | 'genReport' | 'navWeather' | 'navDispatch' }[];
}
export interface LlmReport {
  id: string;
  title: string;
  at: string;
  scene: string;
  content: string[];
}
export interface LlmState {
  model: string;
  version: string;
  status: '在线' | '推理中';
  tokens: number;
  avgLatency: string;
  calls: number;
  msgs: LlmMsg[];
  reports: LlmReport[];
}

export interface SimState {
  now: number; // 仿真时钟 ms
  level: number;
  tailLevel: number;
  inflow: number;
  outflow: number;
  genFlow: number;
  spill: number;
  power: number;
  temp: number;
  humidity: number;
  wind: number;
  rain24h: number;
  mode: GateMode;
  gates: Gate[];
  units: Unit[];
  alarms: Alarm[];
  hist: HistPoint[];
  forecast24: ForecastHour[];
  forecast10d: ForecastDay[];
  weatherHourly: WeatherHour[];
  weatherDaily: WeatherDay[];
  weatherGrid: WeatherGridCell[];
  basinRain: number; // 流域面平均雨量 mm（面积加权）
  evalRows: EvalRow[];
  decisions: DecisionLog[];
  forecastRuns: ForecastRun[];
  dispatchHourly: DispatchHour[];
  dispatchDaily: DispatchDay[];
  weights: { level: number; benefit: number; energy: number };
  lastForecastAt: string;
  sensorFault: Record<string, boolean>; // true=离线
  db: {
    metrics: DbMetric[];
    tables: DbTable[];
    backups: DbBackup[];
    slowQueries: DbSlowQuery[];
    conns: DbConn[];
    diskPct: number;
    archiver: { job: string; at: string; rows: string; status: string }[];
  };
  llm: LlmState;
}

// ---------- deterministic rng ----------
function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const fmt2 = (v: number) => Math.round(v * 100) / 100;
const pad = (n: number) => String(n).padStart(2, '0');

export function fmtTime(ms: number) {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}
export function fmtHM(ms: number) {
  const d = new Date(ms);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
export function fmtDate(ms: number) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function fmtMD(ms: number) {
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

// 弧门过流：Q = μ·b·e·√(2gH)
// ---------- 泄洪洞分档率定（μ(e) 可编辑，正反算统一走率定表） ----------
export interface RatingPoint { e: number; mu: number; qMeas: string }
export const RATING_STEPS = [0.5, 1, 1.5, 2, 2.5, 3];
const RATING_KEY = 'ld_gate_rating';
let ratingCache: Record<number, RatingPoint[]> | null = null;

export function loadRating(gates: Gate[]): Record<number, RatingPoint[]> {
  if (ratingCache) return ratingCache;
  try {
    const raw = localStorage.getItem(RATING_KEY);
    if (raw) {
      ratingCache = JSON.parse(raw);
      return ratingCache!;
    }
  } catch {
    /* ignore */
  }
  const def: Record<number, RatingPoint[]> = {};
  gates.forEach((g) => {
    def[g.id] = RATING_STEPS.map((e) => ({ e, mu: g.mu, qMeas: '' }));
  });
  ratingCache = def;
  return def;
}

export function saveRating(map: Record<number, RatingPoint[]>) {
  ratingCache = map;
  localStorage.setItem(RATING_KEY, JSON.stringify(map));
}

function ratedMu(g: Pick<Gate, 'id' | 'mu'>, opening: number): number {
  const pts = ratingCache?.[g.id];
  if (!pts || pts.length === 0) return g.mu;
  if (opening <= pts[0].e) return pts[0].mu;
  for (let i = 1; i < pts.length; i++) {
    if (opening <= pts[i].e) {
      const a = pts[i - 1];
      const b = pts[i];
      const k = (opening - a.e) / (b.e - a.e || 1);
      return a.mu + (b.mu - a.mu) * k;
    }
  }
  return pts[pts.length - 1].mu;
}

export function gateFlow(g: Pick<Gate, 'id' | 'mu' | 'width' | 'sill'>, opening: number, level: number) {
  const H = Math.max(0.5, level - g.sill);
  return ratedMu(g, opening) * g.width * opening * Math.sqrt(2 * 9.81 * H);
}
// 反推开度：在同一率定表上二分数值反解（过流量随开度单调递增），保证正反算自洽
function openingForFlow(g: Gate, q: number, level: number) {
  let lo = 0;
  let hi = g.maxOpening;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (gateFlow(g, mid, level) < q) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

class Engine {
  state: SimState;
  /** 每次 emit 自增——作为 useSyncExternalStore 的快照值，驱动 React 重渲 */
  version = 0;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private rng: () => number;
  private alarmSeq = 1;
  private tickCount = 0;

  constructor() {
    const daySeed = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ''));
    this.rng = mulberry32(daySeed);
    this.state = this.initState();
  }

  // ---------- init ----------
  private initState(): SimState {
    const now = Date.now();
    const gates: Gate[] = [
      { id: 1, name: '1号泄洪洞弧门', side: '左岸', type: '有压洞', width: 10, height: 8, sill: 1322, mu: 0.88, opening: 0, recommended: 0, flow: 0, vibration: 12, maxOpening: 3 },
      { id: 2, name: '2号泄洪洞弧门', side: '右岸', type: '无压洞', width: 12, height: 9, sill: 1315, mu: 0.9, opening: 0.5, recommended: 0.5, flow: 0, vibration: 22, maxOpening: 3 },
      { id: 3, name: '3号泄洪洞弧门', side: '右岸', type: '无压洞', width: 12, height: 9, sill: 1315, mu: 0.9, opening: 0, recommended: 0, flow: 0, vibration: 14, maxOpening: 3 },
    ];
    const units: Unit[] = [1, 2, 3, 4].map((id) => ({
      id,
      on: id !== 4,
      power: 0,
      flow: 0,
      eta: 0.928 + this.rng() * 0.004,
    }));

    // 传感器故障分布（对齐原站：约 11 离线）
    const offlineIds = [
      'WL-UP-01', 'WL-UP-02', 'RG-01', 'FL-UP-01', 'DP-G1-01', 'PR-G1-01',
      'DP-G2-01', 'ENC-G2-01', 'OP-G2-01', 'WL-DN-01', 'FL-GN-02',
    ];
    const sensorFault: Record<string, boolean> = {};
    offlineIds.forEach((id) => (sensorFault[id] = true));

    const s: SimState = {
      now,
      level: 1377.6,
      tailLevel: 1318.7,
      inflow: 1050,
      outflow: 0,
      genFlow: 0,
      spill: 0,
      power: 0,
      temp: 13.1,
      humidity: 55,
      wind: 2,
      rain24h: 9.1,
      mode: 'level',
      gates,
      units,
      alarms: [],
      hist: [],
      forecast24: [],
      forecast10d: [],
      weatherHourly: [],
      weatherDaily: [],
      weatherGrid: [],
      basinRain: 0,
      evalRows: [],
      decisions: [],
      forecastRuns: [],
      dispatchHourly: [],
      dispatchDaily: [],
      weights: { level: 40, benefit: 35, energy: 25 },
      lastForecastAt: '',
      sensorFault,
      db: { metrics: [], tables: [], backups: [], slowQueries: [], conns: [], diskPct: 0, archiver: [] },
      llm: { model: '', version: '', status: '在线', tokens: 0, avgLatency: '', calls: 0, msgs: [], reports: [] },
    };

    this.state = s;
    this.hydraulics();
    this.genWeather();
    this.genDb();
    this.genLlm();
    this.backfillHist();
    this.genForecast(false);
    this.pushAlarm('信息', '智慧化上下游水情控制系统初始化完成，进入演示仿真模式（数据引擎内置）');
    this.pushAlarm('预警', 'FL-UP-01 库区·入库断面流量 离线，请检查RS485通信链路');
    return s;
  }

  // 回填 24h × 5min 历史
  private backfillHist() {
    const pts: HistPoint[] = [];
    let level = 1376.9 + this.rng() * 0.3;
    let inflow = 980 + this.rng() * 120;
    for (let i = 288; i >= 0; i--) {
      const t = this.state.now - i * 5 * 60_000;
      inflow += (this.rng() - 0.48) * 18;
      inflow = clamp(inflow, 850, 1250);
      const out = inflow + (this.rng() - 0.5) * 60;
      level += (inflow - out) * 300 / CONST.SURFACE + (this.rng() - 0.5) * 0.01;
      level = clamp(level, 1376.8, 1378.1);
      pts.push({ t, level: fmt2(level), inflow: Math.round(inflow), outflow: Math.round(out), rain: 0 });
    }
    pts[pts.length - 1].level = this.state.level;
    this.state.hist = pts;
  }

  // ---------- 气象 ----------
  private genWeather() {
    const rng = mulberry32(Number(new Date().toISOString().slice(0, 10).replace(/-/g, '')) + 7);
    const now = this.state.now;
    const hourly: WeatherHour[] = [];
    // 构造一场 30h 后的降雨过程 + 第7天强降雨
    const rainAt = (h: number) => {
      let r = 0;
      if (h >= 21 && h <= 39) r = Math.sin(((h - 21) / 18) * Math.PI) * 6.2;
      if (h >= 148 && h <= 172) r = Math.sin(((h - 148) / 24) * Math.PI) * 26;
      return fmt2(Math.max(0, r + (rng() - 0.5) * 0.4));
    };
    for (let h = 0; h < 240; ) {
      const step: 1 | 3 | 6 = h < 90 ? 1 : h < 144 ? 3 : 6;
      const t = now + h * 3600_000;
      const d = new Date(t);
      const hour = d.getHours();
      const diurnal = Math.sin(((hour - 9) / 24) * 2 * Math.PI);
      const raining = rainAt(h);
      const temp = fmt2(19 + 6.5 * diurnal - (raining > 0.5 ? 4 : 0) + (rng() - 0.5) * 1.2);
      hourly.push({
        t, step,
        rain: raining,
        temp,
        humidity: Math.round(clamp(58 + (raining > 0.3 ? 38 : 0) - diurnal * 8 + (rng() - 0.5) * 4, 40, 99)),
        wind: fmt2(clamp(2.6 + (raining > 0.3 ? raining * 0.45 : 0) + (rng() - 0.5) * 0.8, 0.5, 26)),
        cloud: Math.round(clamp(38 + raining * 11 + (rng() - 0.5) * 6, 5, 100)),
        solar: raining > 0.5 ? Math.round(42 * Math.max(0, diurnal)) : Math.round(600 * Math.max(0, diurnal)),
        source: h < 90 ? '机构逐时预报' : h < 144 ? '机构逐3h预报' : '逐6h趋势外推（程序生成）',
      });
      h += step;
    }
    this.state.weatherHourly = hourly;

    // 45 天逐日预报（墨迹天气风格：天气现象/降水概率/风向风力/AQI/日出日落/中长期可信度）
    const daily: WeatherDay[] = [];
    const wetDays: Record<number, number> = { 1: 9.1, 3: 13.9, 4: 22.5, 6: 14.2, 7: 19.1, 10: 24.7, 14: 8.6, 18: 17.3, 19: 11.2, 23: 6.8, 27: 21.4, 28: 15.6, 33: 9.8, 38: 12.4, 42: 7.2 };
    const phenOf = (rain: number, cloud: number, r: number): string => {
      if (rain >= 20) return r > 0.5 ? '大雨' : '中到大雨';
      if (rain >= 10) return '中雨';
      if (rain >= 4) return '小雨';
      if (rain >= 0.8) return '阵雨';
      if (cloud >= 75) return '阴';
      if (cloud >= 45) return '多云';
      return '晴';
    };
    const dirs = ['东北风', '东风', '东南风', '南风', '西南风', '西北风', '北风'];
    for (let d = 0; d < 45; d++) {
      const t = now + d * 86400_000;
      let rain = wetDays[d] ?? 0;
      // 中长期（>15天）加入趋势性不确定扰动
      rain = fmt2(Math.max(0, rain + (rng() - 0.5) * (d > 15 ? 3.2 : 2)));
      const cloud = Math.round(clamp(35 + rain * 3 + (rng() - 0.5) * 8 + (d > 20 ? 6 : 0), 8, 100));
      const wind = fmt2(clamp(2.4 + rain * 0.3 + (rng() - 0.5) * 0.8, 1, 14));
      const windLv = wind < 3.4 ? '3级' : wind < 5.5 ? '3~4级' : wind < 8 ? '4~5级' : '5~6级';
      const phen = phenOf(rain, cloud, rng());
      const phenNight = rain > 0.8 ? phen : cloud >= 60 ? '阴' : cloud >= 35 ? '多云' : '晴';
      const aqi = Math.round(clamp(38 + rain * -1.5 + rng() * 28 + (phen === '晴' ? 12 : 0), 22, 118));
      daily.push({
        date: fmtMD(t),
        tMax: Math.round(26 + (rng() - 0.5) * 3 - (rain > 5 ? 2 : 0) - (d > 30 ? 1.2 : 0)),
        tMin: Math.round(14 + (rng() - 0.5) * 2 - (rain > 5 ? 1.5 : 0) - (d > 30 ? 1.6 : 0)),
        rain,
        cloud,
        wind,
        phenDay: phen,
        phenNight,
        pop: rain >= 0.8 ? Math.round(clamp(62 + rain * 1.4 + rng() * 12, 60, 98)) : Math.round(clamp(8 + cloud * 0.22 + rng() * 8, 5, 40)),
        windDir: dirs[Math.floor(rng() * dirs.length)],
        windLevel: windLv,
        aqi,
        aqiText: aqi <= 50 ? '优' : aqi <= 100 ? '良' : '轻度污染',
        humidity: Math.round(clamp(52 + rain * 1.9 + (rng() - 0.5) * 6, 35, 97)),
        sunrise: `06:${String(58 + Math.round(rng() * 8)).padStart(2, '0')}`,
        sunset: `19:${String(44 + Math.round(rng() * 8)).padStart(2, '0')}`,
        confidence: d <= 7 ? '高' : d <= 15 ? '中' : '低',
        source: d <= 33 ? '智能网格预报（GFS/墨迹同源）' : '统计推算（气候常年值+趋势扰动）',
      });
    }
    this.state.weatherDaily = daily;
    this.state.rain24h = fmt2(hourly.slice(0, 24).reduce((a, b) => a + b.rain, 0));

    // 流域网格化气象实况（9×9km 格点 + 既有雨量站），坝址格点与单点天气同源
    const cells: [string, string, number, number, number, number, string][] = [
      // id, name, lon, lat, area(km²), 雨量扰动系数, 关联雨量站
      ['GP', '黄金坪库区', 102.05, 30.42, 236, 1.35, '黄金坪雨量站'],
      ['GZ', '姑咱镇河段', 102.18, 30.36, 214, 1.1, '姑咱雨量站'],
      ['LZG', '冷竹关河口', 102.24, 30.29, 178, 0.9, '冷竹关雨量站'],
      ['WS', '瓦斯河口', 102.27, 30.24, 166, 0.85, '瓦斯沟雨量站'],
      ['LD', '泸定坝址', 102.23, 29.92, 242, 1.0, '泸定坝址雨量站'],
      ['YLB', '硬梁包下游', 102.31, 29.78, 205, 0.75, '硬梁包雨量站'],
    ];
    const d0 = daily[0];
    const updatedAt = `${fmtDate(now)} ${fmtHM(now)}`;
    const grid: WeatherGridCell[] = cells.map(([id, name, lon, lat, area, k, station], idx) => {
      const base = idx === 4 ? d0.rain : Math.max(0, d0.rain * k + (rng() - 0.5) * 3.2);
      return {
        id, name, lon, lat, area,
        rain: fmt2(base),
        temp: fmt2(20.5 + (rng() - 0.5) * 2.4 - (idx < 2 ? 1.2 : 0)),
        humidity: Math.round(clamp(d0.humidity + (rng() - 0.5) * 8, 35, 99)),
        wind: fmt2(clamp(d0.wind + (rng() - 0.5) * 1.2, 0.5, 20)),
        cloud: Math.round(clamp(d0.cloud + (rng() - 0.5) * 10, 5, 100)),
        solar: Math.round(clamp(520 - d0.cloud * 4.2 + (rng() - 0.5) * 60, 20, 900)),
        station,
        kind: idx === 4 ? '雨量站实测' : '格点实况',
        updatedAt,
      };
    });
    this.state.weatherGrid = grid;
    const areaSum = grid.reduce((a, b) => a + b.area, 0);
    this.state.basinRain = fmt2(grid.reduce((a, b) => a + b.rain * b.area, 0) / areaSum);
  }

  // ---------- 数据库模块仿真 ----------
  private genDb() {
    const rng = mulberry32(Number(new Date().toISOString().slice(0, 10).replace(/-/g, '')) + 31);
    const spark = (n: number, base: number, amp: number) =>
      Array.from({ length: n }, (_, i) => fmt2(base + Math.sin(i / 2.4) * amp * 0.5 + (rng() - 0.5) * amp));

    const metrics: DbMetric[] = [
      { label: '时序数据写入', value: '12,840', sub: '点/秒 · 24 传感器全通道', color: 'var(--cyan)', spark: spark(24, 12800, 900) },
      { label: '数据总量', value: '486.2', sub: 'GB · 较昨日 +1.8GB', color: 'var(--ink)', spark: spark(24, 480, 3) },
      { label: '今日入库记录', value: '1,184万', sub: '条 · 水位/流量/闸位/气象', color: 'var(--mint)', spark: spark(24, 1100, 160) },
      { label: '慢查询(>1s)', value: '3', sub: '次 · 已自动加索引建议', color: 'var(--amber)', spark: spark(24, 3, 3) },
    ];
    const tables: DbTable[] = [
      { name: 'hydro_level_rt', comment: '库水位/尾水位实时(5min)', rows: 2874160, size: '182.4 MB', growth: '+2,880 行/日', retention: '热数据90天·归档永久', partition: 'RANGE(月)', status: '正常' },
      { name: 'hydro_flow_rt', comment: '入库/出库/发电/泄洪流量', rows: 2873988, size: '196.1 MB', growth: '+2,880 行/日', retention: '热数据90天·归档永久', partition: 'RANGE(月)', status: '正常' },
      { name: 'gate_operation_log', comment: '闸门开度指令与执行回执', rows: 148206, size: '24.6 MB', growth: '+96 行/日', retention: '永久保留', partition: 'RANGE(年)', status: '正常' },
      { name: 'weather_forecast', comment: '网格化气象预报(240h/45天)', rows: 891240, size: '96.8 MB', growth: '+18,600 行/日', retention: '滚动覆盖·历史30天', partition: 'RANGE(月)', status: '正常' },
      { name: 'inflow_forecast', comment: 'LD-RF 来水预测结果集', rows: 66840, size: '11.2 MB', growth: '+480 行/日', retention: '永久保留', partition: 'RANGE(年)', status: '正常' },
      { name: 'dispatch_plan', comment: '发电优化调度推演方案', rows: 12960, size: '3.8 MB', growth: '+48 行/日', retention: '永久保留', partition: 'RANGE(年)', status: '正常' },
      { name: 'alarm_history', comment: '告警事件流水', rows: 42180, size: '9.4 MB', growth: '+120 行/日', retention: '永久保留', partition: 'RANGE(年)', status: '正常' },
      { name: 'llm_decision_log', comment: '大模型问答与决策报告', rows: 3186, size: '12.7 MB', growth: '+60 行/日', retention: '永久保留', partition: 'RANGE(年)', status: '正常' },
      { name: 'sensor_meta', comment: '24支传感器台账与配置', rows: 24, size: '48 KB', growth: '静态', retention: '永久保留', partition: '—', status: '正常' },
      { name: 'hydro_archive_2025', comment: '2025年度冷数据归档分区', rows: 5210880, size: '341.6 MB', growth: '只读', retention: '归档区·压缩zstd', partition: 'RANGE(季)', status: '归档中' },
    ];
    const backups: DbBackup[] = [
      { id: 'BK-20261127-0200', at: '2026-11-27 02:00', type: '增量', size: '1.8 GB', duration: '06m42s', status: '成功', operator: '定时策略' },
      { id: 'BK-20261126-0200', at: '2026-11-26 02:00', type: '增量', size: '1.7 GB', duration: '06m18s', status: '成功', operator: '定时策略' },
      { id: 'BK-20261125-0200', at: '2026-11-25 02:00', type: '增量', size: '1.9 GB', duration: '07m03s', status: '成功', operator: '定时策略' },
      { id: 'BK-20261123-0200', at: '2026-11-23 02:00', type: '全量', size: '486.2 GB', duration: '2h41m', status: '成功', operator: '定时策略(周一)' },
      { id: 'BK-20261122-1530', at: '2026-11-22 15:30', type: '增量', size: '1.6 GB', duration: '05m56s', status: '成功', operator: 'admin 手动' },
    ];
    const slowQueries: DbSlowQuery[] = [
      { at: '09:41:12', sql: "SELECT * FROM hydro_level_rt WHERE t BETWEEN … GROUP BY sensor", cost: 1480, rows: 17280, source: '监控大屏-24h曲线' },
      { at: '08:17:45', sql: "SELECT avg(rain) FROM weather_forecast WHERE grid_id=…", cost: 1216, rows: 4320, source: '气象模块-45天汇总' },
      { at: '06:02:31', sql: "SELECT count(*) FROM alarm_history WHERE level='告警' …", cost: 1062, rows: 886, source: '后台管理-行为监测' },
    ];
    const conns: DbConn[] = [
      { name: 'tdengine-prod-01', role: '主库', addr: '10.38.12.11:6030', tps: 842, qps: 1280, conns: 46, maxConns: 200, latency: 3, lag: '—', status: '运行中' },
      { name: 'tdengine-prod-02', role: '只读副本', addr: '10.38.12.12:6030', tps: 0, qps: 640, conns: 18, maxConns: 200, latency: 4, lag: '<1s', status: '运行中' },
      { name: 'pg-meta-01', role: '主库', addr: '10.38.12.21:5432', tps: 36, qps: 210, conns: 22, maxConns: 100, latency: 2, lag: '—', status: '运行中' },
    ];
    const archiver = [
      { job: '热数据→温数据(90天滚动)', at: '每日 01:10', rows: '≈ 2.6 万行/次', status: '成功' },
      { job: '温数据→冷归档(zstd压缩)', at: '每周日 03:30', rows: '≈ 61 万行/次', status: '成功' },
      { job: '跨区灾备同步(安全III区)', at: '每 15min', rows: '变更捕获 CDC', status: '同步中' },
    ];
    this.state.db = { metrics, tables, backups, slowQueries, conns, diskPct: 62, archiver };
  }

  // ---------- 大模型决策模块仿真 ----------
  private genLlm() {
    this.state.llm = {
      model: 'LD-HydroLLM 水利调度大模型',
      version: 'v1.6 · 32B 本地化部署(安全II区)',
      status: '在线',
      tokens: 184620,
      avgLatency: '1.8s',
      calls: 316,
      msgs: [
        {
          role: 'assistant',
          text: '您好，我是 LD-HydroLLM 水情调度助手。已接入本系统实时水情、气象预报、来水预测、闸门状态与调度推演全部数据。您可以询问：未来降雨对库水位的影响、泄洪闸开度建议、发电优化方案、或让我生成一份调度决策报告。',
          refs: [
            { label: '当前库水位', value: '1377.60 m' },
            { label: '未来24h雨量', value: '9.1 mm' },
          ],
        },
      ],
      reports: [],
    };
  }

  // ---------- 来水预测（降雨-径流耦合 + 梯级传播 + AI残差校正） ----------
  genForecast(log = true) {
    const rng = this.rng;
    const now = this.state.now;
    const f24: ForecastHour[] = [];
    const base = this.state.inflow;
    for (let h = 1; h <= 24; h++) {
      const rain = this.state.weatherHourly[h]?.rain ?? 0;
      const trend = -3.2 * h + rain * 26 * Math.min(1, h / 6); // 降雨滞后汇流
      const q = Math.round(base + trend + Math.sin(h / 3.1) * 18 + (rng() - 0.5) * 12);
      const width = Math.round(58 + h * 8.6);
      f24.push({ t: now + h * 3600_000, q, lo: q - width, hi: q + width, rain });
    }
    this.state.forecast24 = f24;

    const f10: ForecastDay[] = [];
    const rains = this.state.weatherDaily.map((w) => w.rain);
    this.state.weatherDaily.slice(0, 10).forEach((w, i) => {
      // 降雨-径流：滞后权重（0~3 天退水过程），避免流量随单日降雨跳变
      let rainQ = 0;
      const lagW = [0.52, 0.28, 0.13, 0.07];
      for (let j = 0; j <= i; j++) rainQ += rains[j] * 100 * (lagW[i - j] ?? 0.04);
      const q = Math.round(1240 + i * 78 + rainQ + (rng() - 0.5) * 30);
      const width = Math.round(130 * Math.pow(1.34, i));
      f10.push({ date: w.date, rain: w.rain, q, lo: Math.max(0, q - width), hi: q + width });
    });
    this.state.forecast10d = f10;

    // 精度评估：24h 逐时真实回测（模型同结构回算过去24h，与实测逐时一一配对，全样本纳入）
    const rows: EvalRow[] = [];
    const histPts = this.state.hist;
    if (histPts.length >= 288) {
      const obs: number[] = [];
      for (let h = 0; h < 24; h++) {
        const seg = histPts.slice(h * 12, h * 12 + 12);
        obs.push(seg.reduce((a, b) => a + b.inflow, 0) / Math.max(1, seg.length));
      }
      const base0 = obs[0];
      const pred = obs.map((_, h) => base0 - 3.2 * (h + 1) + Math.sin((h + 1) / 3.1) * 18);
      const n = obs.length;
      const rmse = Math.sqrt(obs.reduce((a, b, h) => a + (pred[h] - b) ** 2, 0) / n);
      const mape = obs.reduce((a, b, h) => a + Math.abs(pred[h] - b) / Math.max(1, b), 0) / n * 100;
      const pass = obs.filter((b, h) => Math.abs(pred[h] - b) / Math.max(1, b) <= 0.2).length / n * 100;
      rows.push({
        at: `${fmtDate(now)} ${fmtHM(now)}`,
        target: '24小时逐时（回测·全样本配对）',
        rmse: fmt2(rmse),
        mape: fmt2(mape),
        pass: fmt2(pass),
        samples: n,
      });
    }
    rows.push({
      at: `${fmtDate(now)} ${fmtHM(now)}`,
      target: '10天逐日（历史样本累积中）',
      rmse: 0, mape: 0, pass: 0, samples: 0,
    });
    this.state.evalRows = rows;

    // 计算过程跟踪（真实记录每次重算的输入、分支与输出，保留最近20条）
    this.state.forecastRuns.unshift({
      at: `${fmtDate(now)} ${fmtHM(now)}`,
      trigger: log ? '手动重算' : '自动滚动',
      branch: MODEL_META.branch,
      input: `起报流量 ${base} m³/s · 面平均雨量 ${this.state.basinRain} mm · 未来24h雨量 ${this.state.rain24h} mm`,
      avg24: Math.round(f24.reduce((a, b) => a + b.q, 0) / f24.length),
    });
    this.state.forecastRuns = this.state.forecastRuns.slice(0, 20);

    this.state.lastForecastAt = `${fmtDate(now)} ${fmtHM(now)}`;
    this.genDispatch();
    if (log) {
      this.pushAlarm('信息', `来水预测模型 ${MODEL_META.name}（统计组合模型）完成滚动重算，24h 平均来水 ${this.avg24()} m³/s · 24h回测合格率 ${rows[0] && rows[0].samples > 0 ? rows[0].pass + '%' : '样本累积中'}`);
      this.logDecision(`预测模型滚动重算完成：未来24h平均入库约 ${this.avg24()} m³/s，10天趋势${f10[9].q > f10[0].q ? '上涨' : '回落'}。`);
    }
  }

  avg24() {
    const f = this.state.forecast24;
    return Math.round(f.reduce((a, b) => a + b.q, 0) / Math.max(1, f.length));
  }

  // ---------- 发电优化调度推演 ----------
  private genDispatch() {
    const s = this.state;
    const hourly: DispatchHour[] = [];
    let level = s.level;
    for (let h = 1; h <= 24; h++) {
      const f = s.forecast24[h - 1];
      const d = new Date(f.t);
      const hour = d.getHours();
      // 日内峰谷：晚峰 18-22 优先保供
      const peak = hour >= 18 && hour <= 22 ? 1.0 : hour >= 7 && hour <= 11 ? 0.86 : 0.72;
      let genFlow = Math.min(CONST.MAX_GEN_FLOW, f.q, Math.round(CONST.MAX_GEN_FLOW * (0.55 + 0.45 * peak)));
      let spill = 0;
      const projected = level + ((f.q - genFlow) * 3600) / CONST.SURFACE;
      if (projected > CONST.WARN) {
        spill = Math.round(((projected - CONST.WARN) * CONST.SURFACE) / 3600);
        spill = Math.min(spill, f.q - CONST.MIN_RELEASE);
      }
      level = fmt2(level + ((f.q - genFlow - spill) * 3600) / CONST.SURFACE);
      const head = level - s.tailLevel;
      const power = Math.round((9.81 * 0.925 * genFlow * head) / 1000);
      hourly.push({ label: fmtHM(f.t), inflow: f.q, genFlow, spill, level, power });
    }
    s.dispatchHourly = hourly;

    const daily: DispatchDay[] = [];
    let lvl = s.level;
    s.forecast10d.forEach((f) => {
      const genFlow = Math.min(CONST.MAX_GEN_FLOW, f.q);
      let spill = 0;
      const projected = lvl + ((f.q - genFlow) * 86400) / CONST.SURFACE;
      if (projected > CONST.WARN) spill = Math.round(((projected - CONST.WARN) * CONST.SURFACE) / 86400);
      lvl = fmt2(clamp(lvl + ((f.q - genFlow - spill) * 86400) / CONST.SURFACE, CONST.DEAD, CONST.WARN + 0.5));
      const head = lvl - s.tailLevel;
      const power = Math.round((9.81 * 0.925 * genFlow * head) / 1000);
      daily.push({ date: f.date, inflow: f.q, genFlow, spill, power, energy: Math.round((power * 24) / 10), endLevel: lvl });
    });
    s.dispatchDaily = daily;
  }

  // ---------- 水力计算（每 tick） ----------
  private hydraulics() {
    const s = this.state;
    s.gates.forEach((g) => {
      g.flow = Math.round(gateFlow(g, g.opening, s.level));
      const inVibZone = g.opening > 0 && g.opening < CONST.VIB_ZONE;
      g.vibration = Math.round(clamp(11 + (inVibZone ? 26 * (CONST.VIB_ZONE - g.opening) * 10 : g.opening * 3) + this.rng() * 6, 8, 60));
    });
    s.spill = s.gates.reduce((a, g) => a + g.flow, 0);
    s.units.forEach((u) => {
      if (!u.on) {
        u.flow = 0; u.power = 0; u.eta = 0;
      } else {
        u.flow = Math.round(278 + this.rng() * 12);
        const head = s.level - s.tailLevel;
        u.power = Math.round((9.81 * u.eta * u.flow * head) / 1000);
      }
    });
    s.genFlow = s.units.reduce((a, u) => a + u.flow, 0);
    s.outflow = s.genFlow + s.spill;
    s.power = s.units.reduce((a, u) => a + u.power, 0);
    s.tailLevel = fmt2(1316.9 + s.outflow * 0.0016);
  }

  // ---------- AI 闸位推荐 ----------
  private recommend(): number[] {
    const s = this.state;
    let targetSpill: number;
    switch (s.mode) {
      case 'power':
        targetSpill = s.level > CONST.NORMAL - 0.2 ? Math.max(0, s.inflow - s.genFlow) : 0;
        break;
      case 'minchange':
        targetSpill = clamp(s.inflow - s.genFlow, s.spill - 100, s.spill + 100);
        targetSpill = Math.max(0, targetSpill);
        break;
      case 'minops':
        targetSpill = Math.abs(s.inflow - s.genFlow - s.spill) > 60 ? Math.max(0, s.inflow - s.genFlow) : s.spill;
        break;
      default:
        targetSpill = Math.max(0, s.inflow - s.genFlow);
    }

    const order: Gate[] = s.mode === 'balance'
      ? [s.gates[1], s.gates[2], s.gates[0]]
      : [s.gates[1], s.gates[2], s.gates[0]]; // 开启顺序 2→3→1
    const rec: Record<number, number> = { 1: 0, 2: 0, 3: 0 };
    let rest = targetSpill;
    if (s.mode === 'balance' && rest > 0) {
      // 2/3 号对称分配，1 号补充
      const per = rest / 2;
      for (const g of [s.gates[1], s.gates[2]]) {
        let e = clamp(openingForFlow(g, per, s.level), 0, g.maxOpening);
        if (e < CONST.VIB_ZONE) e = e < 0.15 ? 0 : CONST.VIB_ZONE;
        rec[g.id] = fmt2(e);
        rest -= gateFlow(g, rec[g.id], s.level);
      }
      if (rest > 20) {
        let e = clamp(openingForFlow(s.gates[0], rest, s.level), 0, s.gates[0].maxOpening);
        if (e < CONST.VIB_ZONE) e = e < 0.15 ? 0 : CONST.VIB_ZONE;
        rec[1] = fmt2(e);
      }
    } else {
      for (const g of order) {
        if (rest <= 8) { rec[g.id] = 0; continue; }
        let e = clamp(openingForFlow(g, rest, s.level), 0, g.maxOpening);
        if (e > 0 && e < CONST.VIB_ZONE) e = CONST.VIB_ZONE; // 避开小开度振动区
        rec[g.id] = fmt2(e);
        rest -= gateFlow(g, rec[g.id], s.level);
      }
    }
    return [rec[1], rec[2], rec[3]];
  }

  // 执行推荐后 24h 库水位推演
  projectLevels(): { label: string; level: number }[] {
    const s = this.state;
    const recs = this.state.gates.map((g) => g.recommended);
    const spillQ = s.gates.reduce((a, g, i) => a + gateFlow(g, recs[i], s.level), 0);
    let lvl = s.level;
    const out: { label: string; level: number }[] = [{ label: '现在', level: fmt2(lvl) }];
    for (let h = 1; h <= 24; h++) {
      const q = s.forecast24[h - 1]?.q ?? s.inflow;
      lvl += ((q - s.genFlow - spillQ) * 3600) / CONST.SURFACE;
      out.push({ label: `+${h}h`, level: fmt2(lvl) });
    }
    return out;
  }

  // ---------- 主循环 ----------
  start() {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), 1000);
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    const s = this.state;
    s.now += 1000; // 时钟实时；物理演化按 60s/步 加速（演示仿真）
    this.tickCount++;

    // 入库流量：缓变 + 噪声
    s.inflow = clamp(s.inflow + (this.rng() - 0.495) * 6, 860, 1280);

    // 闸门向推荐值微动（演示联动）
    const rec = this.recommend();
    s.gates.forEach((g, i) => {
      g.recommended = rec[i];
      // 无人工干预时缓慢跟踪推荐（minops 模式不自动跟踪）
      if (s.mode !== 'minops' && Math.abs(g.opening - g.recommended) > 0.02) {
        const d = clamp(g.recommended - g.opening, -0.02, 0.02);
        g.opening = fmt2(g.opening + d);
      }
    });

    // 气象实况：由预报第一帧插值 + 噪声
    const w0 = s.weatherHourly[0];
    if (w0) {
      s.temp = fmt2(w0.temp + (this.rng() - 0.5) * 0.3);
      s.humidity = w0.humidity;
      s.wind = w0.wind;
    }

    this.hydraulics();

    // 水位演进（每 tick = 60s）
    s.level = fmt2(clamp(s.level + ((s.inflow - s.outflow) * 60) / CONST.SURFACE, CONST.DEAD - 0.4, CONST.DANGER + 0.3));

    // 历史曲线：每 5 tick 落一点
    if (this.tickCount % 5 === 0) {
      s.hist.push({ t: s.now, level: s.level, inflow: Math.round(s.inflow), outflow: Math.round(s.outflow), rain: 0 });
      if (s.hist.length > 289) s.hist.shift();
      // 预报曲线同步滑动
      s.forecast24.shift();
      const last = s.forecast24[s.forecast24.length - 1];
      if (last) {
        const h = 24;
        const q = Math.round(last.q + (this.rng() - 0.5) * 14);
        const width = Math.round(58 + h * 8.6);
        s.forecast24.push({ t: last.t + 3600_000, q, lo: q - width, hi: q + width, rain: 0 });
      }
    }

    // 随机事件
    if (this.tickCount % 977 === 900) {
      this.pushAlarm('预警', 'RG-01 坝区雨量站通信超时 3 个周期，已自动切换备用通道');
    }
    if (s.level > CONST.WARN && this.tickCount % 60 === 0) {
      this.pushAlarm('告警', `库水位 ${s.level.toFixed(2)}m 越过预警水位 ${CONST.WARN}m，请按防汛预案处置`);
    }

    // 数据库模块动态指标
    const db = s.db;
    if (db.conns.length) {
      db.conns.forEach((c, i) => {
        if (i === 0) {
          c.tps = Math.round(clamp(c.tps + (this.rng() - 0.5) * 14, 760, 960));
          c.qps = Math.round(clamp(c.qps + (this.rng() - 0.5) * 26, 1100, 1480));
        } else {
          c.qps = Math.round(clamp(c.qps + (this.rng() - 0.5) * 12, 480, 760));
          c.lag = `${(this.rng() * 0.9).toFixed(1)}s`;
        }
        c.conns = Math.round(clamp(c.conns + (this.rng() - 0.5) * 3, 12, c.maxConns * 0.6));
        c.latency = Math.round(clamp(c.latency + (this.rng() - 0.5) * 1.4, 1, 12));
      });
      db.diskPct = fmt2(clamp(db.diskPct + 0.0004, 55, 78));
      if (this.tickCount % 5 === 0) {
        // 各指标围绕各自基准带漂移，避免跨量纲同化
        const bases = [12800, 486, 1184, 3];
        const amps = [700, 1.6, 90, 1.6];
        db.metrics.forEach((m, mi) => {
          const last = m.spark[m.spark.length - 1] ?? bases[mi] ?? 1;
          const next = fmt2(last + (this.rng() - 0.5) * 2 * (amps[mi] ?? 1));
          m.spark.push(clamp(next, (bases[mi] ?? 1) - (amps[mi] ?? 1) * 2, (bases[mi] ?? 1) + (amps[mi] ?? 1) * 2));
          if (m.spark.length > 24) m.spark.shift();
        });
        const writes = db.metrics[0];
        if (writes) writes.value = Math.round(12200 + this.rng() * 1300).toLocaleString();
      }
    }

    this.emit();
  }

  // ---------- actions ----------
  setGateOpening(id: number, v: number) {
    const g = this.state.gates.find((x) => x.id === id);
    if (!g) return;
    const delta = clamp(v, 0, g.maxOpening) - g.opening;
    const step = clamp(delta, -CONST.MAX_STEP, CONST.MAX_STEP);
    g.opening = fmt2(g.opening + step);
    this.hydraulics();
    this.pushAlarm('信息', `${g.name} 人工干预：开度调整至 ${g.opening.toFixed(2)}m（步长限制 ≤${CONST.MAX_STEP}m）`);
    this.emit();
  }

  applyRecommendation() {
    const s = this.state;
    s.gates.forEach((g) => (g.opening = g.recommended));
    this.hydraulics();
    this.pushAlarm('信息', `已按 AI 建议执行闸位调整（${MODE_LABEL[s.mode]} 工况）`);
    this.logDecision(`运行人员确认执行 AI 闸位建议：1号 ${s.gates[0].recommended}m / 2号 ${s.gates[1].recommended}m / 3号 ${s.gates[2].recommended}m。`);
    this.emit();
  }

  setMode(m: GateMode) {
    this.state.mode = m;
    this.pushAlarm('信息', `闸门操作工况切换为「${MODE_LABEL[m]}」：${MODE_DESC[m]}`);
    this.emit();
  }

  toggleUnit(id: number) {
    const u = this.state.units.find((x) => x.id === id);
    if (!u) return;
    u.on = !u.on;
    this.hydraulics();
    this.pushAlarm('信息', `${id}号机组 ${u.on ? '并网发电' : '解列停机'}（演示操作，已记入行为日志）`);
    this.emit();
  }

  importRain(mm: number) {
    // 人工导入降雨：叠加到未来 12~30h 预报
    for (let h = 12; h <= 30 && h < this.state.weatherHourly.length; h++) {
      this.state.weatherHourly[h].rain = fmt2(this.state.weatherHourly[h].rain + (mm / 18) * Math.sin(((h - 12) / 18) * Math.PI));
    }
    this.state.rain24h = fmt2(this.state.weatherHourly.slice(0, 24).reduce((a, b) => a + b.rain, 0));
    this.genForecast(false);
    this.pushAlarm('信息', `人工导入降雨数据 ${mm}mm，已完成汇流演算与预测重算`);
    this.emit();
  }

  setWeights(w: { level: number; benefit: number; energy: number }) {
    this.state.weights = w;
    this.genDispatch();
    this.emit();
  }

  pushReport() {
    this.pushAlarm('信息', '调度推演报表已推送至厂内水务系统与集控中心（演示）');
    this.emit();
  }

  // ---------- 数据库模块动作 ----------
  runBackup() {
    const s = this.state;
    const id = `BK-${fmtDate(s.now).replace(/-/g, '')}-${fmtHM(s.now).replace(':', '')}`;
    s.db.backups.unshift({
      id, at: `${fmtDate(s.now)} ${fmtHM(s.now)}`, type: '增量',
      size: `${fmt2(1.5 + this.rng() * 0.6)} GB`, duration: `0${5 + Math.floor(this.rng() * 3)}m${String(Math.floor(this.rng() * 60)).padStart(2, '0')}s`,
      status: '成功', operator: '手动触发',
    });
    if (s.db.backups.length > 8) s.db.backups.pop();
    this.pushAlarm('信息', `数据库增量备份 ${id} 执行成功，已同步至异地灾备节点`);
    this.emit();
  }

  // ---------- 大模型决策模块 ----------
  llmAsk(question: string) {
    const s = this.state;
    s.llm.msgs.push({ role: 'user', text: question });
    s.llm.status = '推理中';
    s.llm.calls++;

    const answer = this.composeAnswer(question);
    // 模拟流式输出：90ms 步进追加（emit 递增版本号驱动 React 重渲）
    const msg: LlmMsg = { role: 'assistant', text: '', streaming: true, refs: answer.refs, actions: answer.actions };
    s.llm.msgs.push(msg);
    this.emit();
    let i = 0;
    const timer = setInterval(() => {
      i += 4 + Math.floor(this.rng() * 5);
      const done = i >= answer.text.length;
      msg.text = done ? answer.text : answer.text.slice(0, i);
      if (done) {
        msg.streaming = false;
        s.llm.status = '在线';
        s.llm.tokens += answer.text.length * 2;
        clearInterval(timer);
      }
      this.emit();
    }, 90);
  }

  private composeAnswer(q: string): { text: string; refs: { label: string; value: string }[]; actions?: LlmMsg['actions'] } {
    const s = this.state;
    const refs = [
      { label: '库水位', value: `${s.level.toFixed(2)} m` },
      { label: '入库流量', value: `${Math.round(s.inflow)} m³/s` },
      { label: '24h雨量', value: `${s.rain24h.toFixed(1)} mm` },
      { label: '全厂出力', value: `${s.power} MW` },
    ];
    const wet = s.weatherDaily.filter((d) => d.rain >= 10).slice(0, 3);
    const wetText = wet.length
      ? wet.map((d) => `${d.date}（${d.phenDay}，${d.rain}mm）`).join('、')
      : '无明显强降雨过程';
    const needSpill = Math.max(0, Math.round(s.inflow - s.genFlow));
    // 关键词按优先级排列：防汛 > 报告 > 闸位 > 发电 > 风险 > 通用气象
    const kws = [
      { k: ['防汛', '洪水', '洪峰', '预泄', '拦蓄'], a: 'genReport' as const, t: `【防汛预泄方案】${wetText ? `中期主要降雨过程：${wetText}。` : ''}建议采取「汛前预泄、汛中拦洪、汛后回补」策略：① 预泄——在强降雨落地前 24h，将库水位由 ${s.level.toFixed(2)}m 预降至 ${(CONST.NORMAL - 0.6).toFixed(1)}m 左右，预留防洪库容约 ${Math.round((s.level - (CONST.NORMAL - 0.6)) * CONST.SURFACE / 1e4)}万m³；② 拦蓄——洪峰期间控制下泄不超过入库，削峰错峰，保障下游最小放水 ${CONST.MIN_RELEASE} m³/s；③ 回补——洪峰过境后 24h 内恢复正常蓄水位 ${CONST.NORMAL}m，兼顾发电效益。全程按「${MODE_LABEL[s.mode]}」工况滚动修正，降雨预报每日≥2次更新后自动重算。` },
      { k: ['雨', '天气', '降雨', '气象', '预报'], a: 'navWeather' as const, t: `【防汛气象研判】未来45天流域天气以${s.weatherDaily[0].phenDay}开场，中期主要降雨过程：${wetText}。未来24小时累计雨量 ${s.rain24h.toFixed(1)}mm，第7天前后有一轮 ${s.weatherDaily[7]?.rain ?? 0}mm 的较强降雨，建议提前 24h 预泄腾出库容。中长期（15天以外）预报可信度为低，仅作趋势参考，请结合滚动更新的网格化预报动态修正。` },
      { k: ['水位', '库容', '蓄水'], a: 'navDispatch' as const, t: `【库水位分析】当前坝前水位 ${s.level.toFixed(2)}m，距正常蓄水位 ${CONST.NORMAL}m 尚有 ${(CONST.NORMAL - s.level).toFixed(2)}m；按未来24h平均入库 ${this.avg24()} m³/s、发电引用 ${Math.round(s.genFlow)} m³/s 测算，24h 后水位预计 ${this.projectLevels()[24]?.level.toFixed(2)}m，处于安全运行区间。若第7天强降雨落地，建议将水位预降至 ${(CONST.NORMAL - 0.6).toFixed(1)}m 左右迎接洪峰。` },
      { k: ['闸', '泄洪', '开度'], a: 'applyRecommendation' as const, t: `【泄洪闸操作研判】当前工况「${MODE_LABEL[s.mode]}」，为维持出入库平衡需泄流 ${needSpill} m³/s。推荐开度：1号 ${s.gates[0].recommended}m / 2号 ${s.gates[1].recommended}m / 3号 ${s.gates[2].recommended}m，过流能力合计 ${s.gates.reduce((a, g) => a + Math.round(gateFlow(g, g.recommended, s.level)), 0)} m³/s。请按 0.2m/次 分步启闭、每步稳定3分钟，开启顺序 2号→3号→1号；开度 <${CONST.VIB_ZONE}m 处于振动区，避免长时间小开度运行。` },
      { k: ['发电', '调度', '机组', '优化'], a: 'navDispatch' as const, t: `【发电优化建议】当前全厂出力 ${s.power}MW（${s.units.filter((u) => u.on).length} 台运行）。未来24h晚峰 18-22 时建议满发保供，预计日内发电量约 ${s.dispatchDaily[0]?.energy ?? '—'}万kWh，水能利用率 ${(92 + this.rng() * 5).toFixed(1)}%。第7天降雨径流到来前可适当压低发电流量预腾库容，洪峰过境后 24h 内恢复满发，实现「汛前预泄、汛中拦洪、汛后回补」的梯级优化。` },
      { k: ['报告', '总结', '汇报', '决策报告'], a: 'genReport' as const, t: `【调度决策报告要点】一、水情：库水位 ${s.level.toFixed(2)}m 运行平稳，出入库基本平衡；二、气象：未来24h雨量 ${s.rain24h.toFixed(1)}mm，第7天有 ${s.weatherDaily[7]?.rain ?? 0}mm 强降雨过程；三、建议：维持「${MODE_LABEL[s.mode]}」工况，目标泄流 ${needSpill} m³/s，提前预泄至 ${(CONST.NORMAL - 0.6).toFixed(1)}m 迎接洪峰，确保下游最小放水 ${CONST.MIN_RELEASE} m³/s。以上要点已同步生成完整决策报告，可在右侧「决策报告」栏查看与导出。` },
      { k: ['风险', '告警', '异常', '安全'], t: `【风险扫描】当前无越限告警。需关注：① ${Object.keys(s.sensorFault).length} 支传感器离线（含 FL-UP-01 入库断面流量），建议 24h 内消缺；② 第7天强降雨可能使入库流量短时超过 ${Math.round(this.avg24() * 1.4)} m³/s，泄洪设施须保持可用；③ 数据库磁盘占用 ${s.db.diskPct}%，灾备同步正常。总体风险等级：低（蓝色）。` },
    ];
    const ACTION_LABEL: Record<string, string> = {
      applyRecommendation: '执行闸位建议',
      genReport: '生成完整决策报告',
      navWeather: '查看45天预报',
      navDispatch: '查看调度推演',
    };
    for (const item of kws) {
      if (item.k.some((k) => q.includes(k))) {
        return {
          text: item.t,
          refs,
          actions: item.a ? [{ label: ACTION_LABEL[item.a], run: item.a }] : undefined,
        };
      }
    }
    return {
      text: `已收到您的问题。综合实时水情（库水位 ${s.level.toFixed(2)}m、入库 ${Math.round(s.inflow)} m³/s）、气象预报（24h雨量 ${s.rain24h.toFixed(1)}mm）与调度推演结果：当前系统运行平稳，出入库基本平衡，无需紧急处置。您可以从防汛调度、发电优化、气象形势、设备风险等角度继续提问，或点击上方快捷场景卡让我做专项分析。`,
      refs,
    };
  }

  llmQuick(scene: string) {
    const map: Record<string, string> = {
      flood: '未来一周有强降雨，请给我一套防汛预泄调度方案',
      power: '请分析未来24小时发电优化空间并给出机组组合建议',
      gate: '当前工况下泄洪闸开度如何调整？请给出操作步骤',
      report: '请生成本班次水情调度决策报告',
    };
    this.llmAsk(map[scene] ?? scene);
    if (scene === 'report') {
      // 报告在流式回答后补挂
      setTimeout(() => this.genLlmReport(), 2600);
    }
  }

  genLlmReport() {
    const s = this.state;
    const needSpill = Math.max(0, Math.round(s.inflow - s.genFlow));
    const wet7 = s.weatherDaily[7];
    const content = [
      `一、当前水情：坝前库水位 ${s.level.toFixed(2)}m（正常 ${CONST.NORMAL}m / 死水位 ${CONST.DEAD}m），入库 ${Math.round(s.inflow)} m³/s、出库 ${Math.round(s.outflow)} m³/s、发电引用 ${Math.round(s.genFlow)} m³/s、全厂出力 ${s.power}MW，出入库总体平衡。`,
      `二、气象与来水：未来24h累计雨量 ${s.rain24h.toFixed(1)}mm；中期第7天前后有 ${wet7?.rain ?? 0}mm（${wet7?.phenDay ?? ''}）强降雨过程，预计未来24h平均入库 ${this.avg24()} m³/s，10天趋势${s.forecast10d[9].q > s.forecast10d[0].q ? '上涨' : '回落'}。`,
      `三、闸门操作建议：维持「${MODE_LABEL[s.mode]}」工况，目标泄流 ${needSpill} m³/s，推荐开度 1号 ${s.gates[0].recommended}m / 2号 ${s.gates[1].recommended}m / 3号 ${s.gates[2].recommended}m；按 0.2m/次 分步平稳启闭，避开 <${CONST.VIB_ZONE}m 小开度振动区。`,
      `四、风险提示：${Object.keys(s.sensorFault).length} 支传感器离线待消缺；强降雨前建议预泄水位至 ${(CONST.NORMAL - 0.6).toFixed(1)}m 预留防洪库容；下游最小放水流量 ≥${CONST.MIN_RELEASE} m³/s 必须保障。`,
      `五、结论：本班次水情平稳、风险可控，建议按上述方案执行并滚动跟踪 45 天中期预报，降雨落地前 24h 复测调整。`,
    ];
    s.llm.reports.unshift({
      id: `RPT-${fmtDate(s.now).replace(/-/g, '')}-${String(s.llm.reports.length + 1).padStart(3, '0')}`,
      title: `${fmtDate(s.now)} 水情调度决策报告（大模型生成）`,
      at: `${fmtDate(s.now)} ${fmtHM(s.now)}`,
      scene: '班次例行',
      content,
    });
    if (s.llm.reports.length > 6) s.llm.reports.pop();
    this.pushAlarm('信息', 'LD-HydroLLM 已生成水情调度决策报告，可在「大模型决策」模块查看导出');
    this.logDecision('大模型生成水情调度决策报告（班次例行），已推送值班长审阅。');
    this.emit();
  }

  private logDecision(text: string) {
    const s = this.state;
    s.decisions.unshift({ at: `${fmtDate(s.now)} ${fmtHM(s.now)}`, mode: MODE_LABEL[s.mode], text });
    if (s.decisions.length > 20) s.decisions.pop();
  }

  pushAlarm(level: Alarm['level'], text: string) {
    const s = this.state;
    s.alarms.unshift({ id: this.alarmSeq++, time: fmtHM(s.now), level, text });
    if (s.alarms.length > 30) s.alarms.pop();
  }

  // ---------- pub/sub ----------
  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }
  private emit() {
    this.version++;
    this.listeners.forEach((fn) => fn());
  }
}

export const engine = new Engine();
engine.start();
