import { useState } from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { engine } from '../../engine/sim';
import { useSimState } from '../../hooks/useSim';
import { Led, Panel, Pill, SectionTitle, Sparkline, Td, Th } from '../../components/ui';
import { toast } from 'sonner';

const tipStyle = {
  contentStyle: { background: '#0c1220', border: '1px solid #1a2540', borderRadius: 4, fontSize: 12 },
  labelStyle: { color: '#7d8ca8', fontFamily: 'JetBrains Mono' },
  itemStyle: { fontFamily: 'JetBrains Mono' },
};

export default function Database() {
  const s = useSimState();
  const db = s.db;
  const [selected, setSelected] = useState(db.tables[0]?.name ?? '');

  const sel = db.tables.find((t) => t.name === selected) ?? db.tables[0];
  const previewRows = sel ? previewOf(sel.name, sel.rows) : [];

  // 写入吞吐趋势（用第一个指标的 spark 构造）
  const tpsTrend = (db.metrics[0]?.spark ?? []).map((v, i) => ({ i, v }));

  return (
    <div className="rise-in space-y-4">
      <div>
        <h2 className="text-[18px] font-bold">数据库管理模块</h2>
        <p className="mt-1 text-[12px] text-[var(--ink-dim)]">
          TDengine 时序集群（水位/流量/闸位秒级入库） + PostgreSQL 元数据 · 热/温/冷三级存储 · 异地灾备每 15min 同步 · 数据治理符合《电力监控系统安全防护规定》
        </p>
      </div>

      {/* 核心指标 */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {db.metrics.map((m) => (
          <Panel key={m.label} className="!p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="label-caps mb-1">{m.label}</div>
                <div className="num text-[24px] font-bold leading-none" style={{ color: m.color }}>{m.value}</div>
                <div className="mt-1.5 truncate text-[10.5px] text-[var(--ink-faint)]">{m.sub}</div>
              </div>
              <Sparkline data={m.spark} color={m.color} width={86} height={34} />
            </div>
          </Panel>
        ))}
      </div>

      {/* 集群连接 + 磁盘 */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-3">
        <Panel pad={false} className="xl:col-span-2">
          <div className="flex items-center justify-between border-b border-[var(--line)] p-3">
            <span className="label-caps">数据库集群连接（实时）</span>
            <Pill color="var(--mint)" pulse>3 节点全部在线</Pill>
          </div>
          <table className="w-full min-w-[760px]">
            <thead>
              <tr><Th>节点</Th><Th>角色</Th><Th>地址</Th><Th>TPS</Th><Th>QPS</Th><Th>连接数</Th><Th>时延</Th><Th>复制延迟</Th><Th>状态</Th></tr>
            </thead>
            <tbody>
              {db.conns.map((c) => (
                <tr key={c.name} className="hover:bg-[rgba(17,26,43,.5)]">
                  <Td className="text-[var(--cyan)]">{c.name}</Td>
                  <Td mono={false}>
                    <Pill color={c.role === '主库' ? 'var(--cyan)' : 'var(--ink-dim)'}>{c.role}</Pill>
                  </Td>
                  <Td className="text-[var(--ink-faint)]">{c.addr}</Td>
                  <Td>{c.tps}</Td>
                  <Td>{c.qps}</Td>
                  <Td>
                    <span className={c.conns > c.maxConns * 0.7 ? 'text-[var(--amber)]' : ''}>{c.conns}</span>
                    <span className="text-[var(--ink-faint)]">/{c.maxConns}</span>
                  </Td>
                  <Td><span style={{ color: c.latency > 8 ? 'var(--amber)' : 'var(--mint)' }}>{c.latency}ms</span></Td>
                  <Td>{c.lag}</Td>
                  <Td mono={false}>
                    <span className="inline-flex items-center gap-1.5"><Led color="var(--mint)" /><span className="text-[var(--mint)]">{c.status}</span></span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="border-t border-[#141d33] px-3 py-2.5">
            <div className="mb-1 flex items-center justify-between text-[10.5px] text-[var(--ink-faint)]">
              <span>时序写入吞吐（点/秒 · 近24采样）</span>
              <span className="num text-[var(--cyan)]">{db.metrics[0]?.value} 点/s</span>
            </div>
            <div className="h-[72px]">
              <ResponsiveContainer>
                <LineChart data={tpsTrend} margin={{ top: 4, right: 6, bottom: 0, left: -6 }}>
                  <CartesianGrid stroke="#141d33" vertical={false} />
                  <XAxis dataKey="i" hide />
                  <YAxis domain={[11000, 14500]} tickFormatter={(v) => `${(Number(v) / 1000).toFixed(1)}k`} tick={{ fontSize: 9, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
                  <Tooltip {...tipStyle} labelFormatter={() => ''} />
                  <Line type="monotone" dataKey="v" name="写入吞吐" stroke="#22d3ee" strokeWidth={1.6} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </Panel>

        <Panel>
          <SectionTitle>存储水位</SectionTitle>
          <div className="flex items-center justify-center py-1">
            <DiskGauge pct={db.diskPct} />
          </div>
          <div className="mt-2 space-y-2">
            {db.archiver.map((a) => (
              <div key={a.job} className="rounded border border-[#141d33] bg-[rgba(5,8,16,.4)] px-2.5 py-2">
                <div className="flex items-center justify-between text-[11.5px]">
                  <span className="text-[var(--ink)]">{a.job}</span>
                  <Pill color={a.status === '同步中' ? 'var(--cyan)' : 'var(--mint)'} pulse={a.status === '同步中'}>{a.status}</Pill>
                </div>
                <div className="num mt-1 text-[10px] text-[var(--ink-faint)]">{a.at} · {a.rows}</div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      {/* 数据表目录 + 预览 */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-5">
        <Panel pad={false} className="xl:col-span-3">
          <div className="flex items-center justify-between border-b border-[var(--line)] p-3">
            <span className="label-caps">数据表目录（{db.tables.length} 张业务表）</span>
            <span className="num text-[10px] text-[var(--ink-faint)]">点击表名查看数据预览</span>
          </div>
          <div className="max-h-[360px] overflow-auto">
            <table className="w-full min-w-[720px]">
              <thead className="sticky top-0 bg-[var(--panel)]">
                <tr><Th>表名</Th><Th>说明</Th><Th>行数</Th><Th>大小</Th><Th>日增量</Th><Th>分区</Th><Th>状态</Th></tr>
              </thead>
              <tbody>
                {db.tables.map((t) => (
                  <tr
                    key={t.name}
                    onClick={() => setSelected(t.name)}
                    className={`cursor-pointer transition-colors ${selected === t.name ? 'bg-[rgba(34,211,238,.08)]' : 'hover:bg-[rgba(17,26,43,.5)]'}`}
                  >
                    <Td className="text-[var(--cyan)]">{t.name}</Td>
                    <Td mono={false} className="text-[var(--ink-dim)]">{t.comment}</Td>
                    <Td>{t.rows.toLocaleString()}</Td>
                    <Td>{t.size}</Td>
                    <Td className="text-[var(--ink-faint)]">{t.growth}</Td>
                    <Td className="text-[var(--ink-faint)]">{t.partition}</Td>
                    <Td mono={false}>
                      <span style={{ color: t.status === '正常' ? 'var(--mint)' : 'var(--amber)' }}>{t.status}</span>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel pad={false} className="xl:col-span-2">
          <div className="border-b border-[var(--line)] p-3">
            <span className="label-caps">数据预览 · {sel?.name}</span>
            <p className="mt-0.5 text-[10px] text-[var(--ink-faint)]">保留策略：{sel?.retention}</p>
          </div>
          <div className="max-h-[326px] overflow-auto p-2">
            <table className="w-full">
              <thead className="sticky top-0 bg-[var(--panel)]">
                <tr>{previewCols(sel?.name ?? '').map((c) => <Th key={c}>{c}</Th>)}</tr>
              </thead>
              <tbody>
                {previewRows.map((r, i) => (
                  <tr key={i}>{r.map((c, j) => <Td key={j} className={j === 0 ? 'text-[var(--ink-faint)]' : ''}>{c}</Td>)}</tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* 备份 + 慢查询 */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <Panel pad={false}>
          <div className="flex items-center justify-between border-b border-[var(--line)] p-3">
            <span className="label-caps">备份与恢复</span>
            <button
              onClick={() => { engine.runBackup(); toast.success('增量备份已执行并同步灾备'); }}
              className="rounded bg-[rgba(34,211,238,.12)] px-3 py-1.5 text-[11px] font-medium text-[var(--cyan)] transition-colors hover:bg-[rgba(34,211,238,.22)]"
            >
              立即增量备份
            </button>
          </div>
          <table className="w-full min-w-[560px]">
            <thead>
              <tr><Th>备份编号</Th><Th>时间</Th><Th>类型</Th><Th>大小</Th><Th>耗时</Th><Th>状态</Th><Th>触发</Th></tr>
            </thead>
            <tbody>
              {db.backups.map((b) => (
                <tr key={b.id} className="hover:bg-[rgba(17,26,43,.5)]">
                  <Td className="text-[var(--cyan)]">{b.id}</Td>
                  <Td>{b.at}</Td>
                  <Td mono={false}><Pill color={b.type === '全量' ? 'var(--amber)' : 'var(--cyan)'}>{b.type}</Pill></Td>
                  <Td>{b.size}</Td>
                  <Td>{b.duration}</Td>
                  <Td mono={false}><span className="text-[var(--mint)]">✓ {b.status}</span></Td>
                  <Td mono={false} className="text-[var(--ink-faint)]">{b.operator}</Td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="border-t border-[#141d33] px-3 py-2 text-[10.5px] text-[var(--ink-faint)]">
            策略：每日 02:00 增量 / 每周一 02:00 全量 · 保留 30 天 · 异地灾备（安全III区）RPO≤15min / RTO≤30min
          </p>
        </Panel>

        <Panel pad={false}>
          <div className="flex items-center justify-between border-b border-[var(--line)] p-3">
            <span className="label-caps">慢查询监控（&gt;1s · 今日 {db.slowQueries.length} 次）</span>
            <Pill color="var(--amber)">已生成索引优化建议</Pill>
          </div>
          <div className="space-y-2 p-3">
            {db.slowQueries.map((q, i) => (
              <div key={i} className="rounded border border-[#141d33] bg-[rgba(5,8,16,.45)] px-3 py-2.5">
                <div className="flex items-center justify-between">
                  <span className="num text-[10px] text-[var(--ink-faint)]">{q.at} · {q.source}</span>
                  <span className="num text-[12px] font-semibold text-[var(--amber)]">{q.cost} ms</span>
                </div>
                <p className="num mt-1.5 truncate text-[11px] text-[var(--ink-dim)]" title={q.sql}>{q.sql}</p>
                <div className="num mt-1 text-[10px] text-[var(--ink-faint)]">扫描 {q.rows.toLocaleString()} 行 · 建议：对过滤字段建复合索引 / 按分区裁剪</div>
              </div>
            ))}
            <div className="rounded border border-[rgba(52,211,153,.25)] bg-[rgba(52,211,153,.06)] px-3 py-2 text-[11px] leading-relaxed text-[var(--ink-dim)]">
              <span className="text-[var(--mint)]">治理结论：</span>
              今日慢查询均为大时间窗聚合，已在 hydro_level_rt(t, sensor) 建立覆盖索引，预计耗时下降 82%。
            </div>
          </div>
        </Panel>
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--ink-faint)]">
        架构说明：高频时序数据（水位/流量/闸位/气象，秒级）落 TDengine 集群，台账/用户/配置等关系数据落 PostgreSQL；90 天热数据在线可查，季度归档 zstd 压缩（压缩比 ≈7:1），全部备份经正向隔离装置同步至安全III区灾备中心。
      </p>
    </div>
  );
}

function DiskGauge({ pct }: { pct: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  const off = c * (1 - pct / 100);
  const color = pct > 80 ? 'var(--red)' : pct > 70 ? 'var(--amber)' : 'var(--cyan)';
  return (
    <div className="relative h-[124px] w-[124px]">
      <svg viewBox="0 0 124 124" className="h-full w-full -rotate-90">
        <circle cx="62" cy="62" r={r} fill="none" stroke="#1a2540" strokeWidth="9" />
        <circle cx="62" cy="62" r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={off}
          style={{ transition: 'stroke-dashoffset .6s ease', filter: 'drop-shadow(0 0 6px rgba(34,211,238,.5))' }} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="label-caps">磁盘占用</span>
        <span className="num text-[26px] font-bold" style={{ color }}>{pct.toFixed(1)}<span className="text-[13px]">%</span></span>
        <span className="num text-[10px] text-[var(--ink-faint)]">486.2 / 784 GB</span>
      </div>
    </div>
  );
}

function previewCols(table: string): string[] {
  if (table.includes('level')) return ['时间', '坝前水位(m)', '尾水位(m)', '采集器'];
  if (table.includes('flow')) return ['时间', '入库(m³/s)', '出库(m³/s)', '发电(m³/s)', '泄洪(m³/s)'];
  if (table.includes('gate')) return ['时间', '闸门', '指令开度(m)', '回执开度(m)', '操作员'];
  if (table.includes('weather')) return ['预报时效', '网格', '雨量(mm)', '气温(℃)', '湿度(%)'];
  if (table.includes('inflow')) return ['日期', '预测流量', '置信下界', '置信上界', '模型'];
  if (table.includes('dispatch')) return ['日期', '入库', '发电流量', '弃水', '末水位'];
  if (table.includes('alarm')) return ['时间', '等级', '内容', '确认人'];
  if (table.includes('llm')) return ['时间', '场景', '输入Tokens', '输出Tokens'];
  if (table.includes('sensor')) return ['编号', '类型', '分区', '状态'];
  return ['归档季', '起始时间', '结束时间', '行数'];
}

function previewOf(table: string, rows: number): string[][] {
  void rows;
  const now = Date.now();
  const t = (min: number) => {
    const d = new Date(now - min * 60000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  if (table.includes('level')) return [[t(5), '1377.62', '1318.71', 'WL-UP-03'], [t(10), '1377.61', '1318.70', 'WL-UP-03'], [t(15), '1377.60', '1318.69', 'WL-UP-03'], [t(20), '1377.61', '1318.71', 'WL-UP-03'], [t(25), '1377.59', '1318.68', 'WL-UP-03']];
  if (table.includes('flow')) return [[t(5), '1048', '1035', '865', '170'], [t(10), '1052', '1041', '866', '175'], [t(15), '1044', '1038', '864', '174'], [t(20), '1055', '1040', '867', '173'], [t(25), '1049', '1036', '863', '173']];
  if (table.includes('gate')) return [[t(12), '2号泄洪洞', '0.50', '0.50', 'AI建议'], [t(64), '2号泄洪洞', '0.55', '0.50', '调度令'], [t(130), '1号泄洪洞', '0.00', '0.00', '巡检'], [t(300), '3号泄洪洞', '0.00', '0.00', '巡检'], [t(480), '2号泄洪洞', '0.50', '0.50', 'AI建议']];
  if (table.includes('weather')) return [['+1h', 'G-0907', '0.0', '13.2', '58'], ['+2h', 'G-0907', '0.0', '12.8', '61'], ['+3h', 'G-0907', '0.2', '12.1', '66'], ['+6h', 'G-0907', '1.1', '11.4', '78'], ['+12h', 'G-0907', '3.6', '10.2', '91']];
  if (table.includes('inflow')) return [['11/28', '1218', '1088', '1348', 'LD-RF v2.3'], ['11/29', '1296', '1122', '1470', 'LD-RF v2.3'], ['11/30', '1374', '1152', '1596', 'LD-RF v2.3'], ['12/01', '1452', '1178', '1726', 'LD-RF v2.3'], ['12/02', '1530', '1200', '1860', 'LD-RF v2.3']];
  if (table.includes('dispatch')) return [['11/28', '1218', '1218', '0', '1377.72'], ['11/29', '1296', '1296', '0', '1377.83'], ['11/30', '1374', '1374', '0', '1377.96'], ['12/01', '1452', '1452', '0', '1378.10'], ['12/02', '1530', '1530', '0', '1378.24']];
  if (table.includes('alarm')) return [[t(31), '预警', 'RG-01 雨量站通信超时，已切备用通道', '值班长'], [t(95), '信息', '来水预测模型滚动重算完成', '—'], [t(160), '信息', '2号弧门按AI建议执行 0.50m', 'operator'], [t(400), '预警', 'FL-UP-01 入库断面流量离线', '待消缺'], [t(720), '信息', '数据库增量备份成功', '—']];
  if (table.includes('llm')) return [[t(22), '防汛预泄问策', '2,418', '986'], [t(58), '班次决策报告', '3,102', '1,540'], [t(143), '闸位操作研判', '1,876', '702'], [t(300), '气象形势研判', '2,204', '868'], [t(512), '发电优化建议', '2,690', '1,120']];
  if (table.includes('sensor')) return [['WL-UP-03', '雷达水位', '库区', '在线'], ['RG-02', '翻斗雨量', '坝区', '在线'], ['FL-GN-01', '电磁流量', '发电引水', '在线'], ['DP-G2-01', '开度仪', '泄洪闸', '离线'], ['PR-G3-01', '压力脉动', '泄洪闸', '在线']];
  return [['2025-Q3', '2025-07-01', '2025-09-30', '1,736,960'], ['2025-Q2', '2025-04-01', '2025-06-30', '1,720,320'], ['2025-Q1', '2025-01-01', '2025-03-31', '1,713,600']];
}
