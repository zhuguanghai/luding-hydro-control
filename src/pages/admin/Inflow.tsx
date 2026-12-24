import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { engine, fmtHM, fmtDate, MODEL_META, FORECAST_PARAMS } from '../../engine/sim';
import { exportCsv } from '../../engine/export';
import { audit } from '../../engine/auth';
import { useSimState } from '../../hooks/useSim';
import { Panel, Pill, SectionTitle, Td, Th } from '../../components/ui';
import { toast } from 'sonner';

const tipStyle = {
  contentStyle: { background: '#0c1220', border: '1px solid #1a2540', borderRadius: 4, fontSize: 12 },
  labelStyle: { color: '#7d8ca8', fontFamily: 'JetBrains Mono' },
  itemStyle: { fontFamily: 'JetBrains Mono' },
};

export default function Inflow() {
  const s = useSimState();

  return (
    <div className="rise-in space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-bold">来水预测应用</h2>
          <p className="mt-1 text-[12px] text-[var(--ink-dim)]">
            模型：<b className="text-[var(--cyan)]">{MODEL_META.name}</b>（{MODEL_META.algo}）· 生成于 <span className="num">{s.lastForecastAt}</span>
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => { engine.genForecast(); audit('来水预测手动重算', `${MODEL_META.name} 统计组合模型滚动重算`); toast.success('预测模型已滚动重算'); }}
            className="rounded bg-[rgba(34,211,238,.14)] px-3 py-1.5 text-[12px] font-medium text-[var(--cyan)] transition-colors hover:bg-[rgba(34,211,238,.24)]"
          >
            重新计算
          </button>
          <button
            onClick={() => {
              exportCsv(
                `来水预测报告_${fmtDate(Date.now())}.csv`,
                `来水预测报告（${MODEL_META.name} · ${MODEL_META.algo}）`,
                ['预报对象', '时段/日期', '预测流量(m³/s)', '区间下限(m³/s)', '区间上限(m³/s)', '关联雨量(mm)', '生成时间(北京时间)', '模型分支'],
                [
                  ...s.forecast24.map((f) => {
                    const d = new Date(f.t);
                    return ['未来24小时逐时', `${d.getDate()}日${String(d.getHours()).padStart(2, '0')}时`, f.q, f.lo, f.hi, f.rain, s.lastForecastAt, MODEL_META.branch] as (string | number)[];
                  }),
                  ...s.forecast10d.map((f) => ['未来10天逐日', f.date, f.q, f.lo, f.hi, f.rain, s.lastForecastAt, MODEL_META.branch] as (string | number)[]),
                ],
                '全部24个逐时与10个逐日预测完整导出；达标前预测结果仅供研究参考，不作为生产调度与考核依据',
              );
              audit('导出来水预测报告', '24h逐时 + 10天逐日全量');
              toast.success('预测报告已导出（全量24h+10天）');
            }}
            className="rounded border border-[var(--line)] px-3 py-1.5 text-[12px] text-[var(--ink-dim)] transition-colors hover:border-[var(--cyan)] hover:text-[var(--cyan)]"
          >
            导出/打印
          </button>
        </div>
      </div>

      {/* 算法与版本如实说明（对应甲方核查：版本标识与实际运行分支必须一致） */}
      <Panel>
        <SectionTitle>算法结构与版本说明（如实标注 · 可现场复核）</SectionTitle>
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="rounded border border-[#141d33] bg-[rgba(5,8,16,.4)] p-3">
            <div className="label-caps mb-1.5">当前生产运行分支</div>
            <p className="text-[12px] leading-relaxed text-[var(--ink-dim)]">
              {MODEL_META.name} · {MODEL_META.branch}。预测公式全部由起报流量自回归、趋势退水（-3.2 m³/(s·h)）、日内周期项（振幅18 m³/s）、降雨滞后汇流（增益26 m³/(s·mm)、时滞6h）组成，参数见下方参数管理表，计算过程逐次留痕。
            </p>
          </div>
          <div className="rounded border border-[#141d33] bg-[rgba(5,8,16,.4)] p-3">
            <div className="label-caps mb-1.5">深度学习模型状态声明</div>
            <p className="text-[12px] leading-relaxed text-[var(--ink-dim)]">
              {MODEL_META.note} 训练样本、权重、日志等资料随研发进度单独交付说明，不以固化系数冒充机器学习成果。
            </p>
          </div>
          <div className="rounded border border-[#141d33] bg-[rgba(5,8,16,.4)] p-3">
            <div className="label-caps mb-1.5">数据输入（API自动接入）</div>
            <div className="flex flex-wrap gap-1.5">
              {['实时水情（传感器+水调）', '流域面平均雨量（6格点加权）', '历史气象/径流资料', '黄金坪下泄流量', '240h网格气象预报'].map((t) => (
                <Pill key={t} color="var(--cyan)">{t}</Pill>
              ))}
            </div>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <Panel>
          <SectionTitle>未来24小时逐时入库流量预测（含置信区间）</SectionTitle>
          <div className="h-[230px]">
            <ResponsiveContainer>
              <AreaChart data={s.forecast24} margin={{ top: 6, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid stroke="#141d33" vertical={false} />
                <XAxis dataKey="t" tickFormatter={(t) => fmtHM(Number(t))} tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={{ stroke: '#1a2540' }} minTickGap={46} />
                <YAxis tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
                <Tooltip {...tipStyle} labelFormatter={(t) => fmtHM(Number(t))} />
                <Area type="monotone" dataKey={(d) => [d.lo, d.hi]} name="置信区间" stroke="none" fill="#22d3ee" fillOpacity={0.12} isAnimationActive={false} />
                <Line type="monotone" dataKey="q" name="预测流量" stroke="#22d3ee" strokeWidth={1.8} dot={false} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>
        <Panel>
          <SectionTitle>未来10天逐日入库流量预测（叠加日降雨）</SectionTitle>
          <div className="h-[230px]">
            <ResponsiveContainer>
              <ComposedChart data={s.forecast10d} margin={{ top: 6, right: 4, bottom: 0, left: -12 }}>
                <CartesianGrid stroke="#141d33" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={{ stroke: '#1a2540' }} />
                <YAxis yAxisId="q" tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
                <YAxis yAxisId="r" orientation="right" tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
                <Tooltip {...tipStyle} />
                <Bar yAxisId="r" dataKey="rain" name="日降雨(mm)" fill="#34d399" fillOpacity={0.55} isAnimationActive={false} />
                <Line yAxisId="q" type="monotone" dataKey="q" name="预测流量" stroke="#22d3ee" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                <Line yAxisId="q" type="monotone" dataKey="hi" name="上限" stroke="#22d3ee" strokeWidth={0.8} strokeDasharray="3 3" dot={false} isAnimationActive={false} />
                <Line yAxisId="q" type="monotone" dataKey="lo" name="下限" stroke="#22d3ee" strokeWidth={0.8} strokeDasharray="3 3" dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <Panel pad={false}>
          <div className="border-b border-[var(--line)] p-3"><span className="label-caps">未来24小时逐时预测明细表（含来水区间）</span></div>
          <div className="max-h-[320px] overflow-auto">
            <table className="w-full min-w-[640px]">
              <thead className="sticky top-0 bg-[var(--panel)]">
                <tr><Th>时段</Th><Th>预测流量(m³/s)</Th><Th>来水区间(m³/s)</Th><Th>区间下限</Th><Th>区间上限</Th><Th>区间宽度</Th></tr>
              </thead>
              <tbody>
                {s.forecast24.map((f) => {
                  const d = new Date(f.t);
                  return (
                    <tr key={f.t}>
                      <Td>{d.getDate()}日 {String(d.getHours()).padStart(2, '0')}时</Td>
                      <Td className="text-[var(--cyan)]">{f.q}</Td>
                      <Td className="text-[var(--mint)]">{f.lo} ~ {f.hi}</Td>
                      <Td>{f.lo}</Td>
                      <Td>{f.hi}</Td>
                      <Td className="text-[var(--ink-faint)]">±{Math.round((f.hi - f.lo) / 2)}</Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel pad={false}>
          <div className="border-b border-[var(--line)] p-3"><span className="label-caps">未来10天逐日预测明细表（含来水区间）</span></div>
          <div className="max-h-[320px] overflow-auto">
            <table className="w-full min-w-[720px]">
              <thead className="sticky top-0 bg-[var(--panel)]">
                <tr><Th>日期</Th><Th>日降雨(mm)</Th><Th>预测流量(m³/s)</Th><Th>来水区间(m³/s)</Th><Th>区间下限</Th><Th>区间上限</Th><Th>区间宽度</Th></tr>
              </thead>
              <tbody>
                {s.forecast10d.map((f) => (
                  <tr key={f.date} className={f.rain > 8 ? 'bg-[rgba(34,211,238,.05)]' : ''}>
                    <Td>{f.date}</Td>
                    <Td className={f.rain > 8 ? 'text-[var(--mint)]' : ''}>{f.rain}</Td>
                    <Td className="text-[var(--cyan)]">{f.q}</Td>
                    <Td className="text-[var(--mint)]">{f.lo} ~ {f.hi}</Td>
                    <Td>{f.lo}</Td>
                    <Td>{f.hi}</Td>
                    <Td className="text-[var(--ink-faint)]">±{Math.round((f.hi - f.lo) / 2)}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      {/* 模型参数管理 + 计算过程跟踪（参数不再固化黑箱，版本与分支一致可查） */}
      <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
        <Panel pad={false}>
          <div className="border-b border-[var(--line)] p-3">
            <span className="label-caps">模型参数管理（{MODEL_META.name} · 当前生效参数集）</span>
          </div>
          <div className="max-h-[320px] overflow-auto">
            <table className="w-full min-w-[640px]">
              <thead className="sticky top-0 bg-[var(--panel)]">
                <tr><Th>参数名称</Th><Th>当前值</Th><Th>单位</Th><Th>率定依据</Th><Th>业务含义</Th></tr>
              </thead>
              <tbody>
                {FORECAST_PARAMS.map((p) => (
                  <tr key={p.key}>
                    <Td mono={false}>{p.name}</Td>
                    <Td className="text-[var(--cyan)]">{p.value}</Td>
                    <Td>{p.unit}</Td>
                    <Td mono={false} className="text-[var(--amber)]">{p.basis}</Td>
                    <Td mono={false} className="text-[var(--ink-dim)]">{p.desc}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[#141d33] p-3 text-[11px] leading-relaxed text-[var(--ink-faint)]">
            参数全部明示且与预测公式一一对应，非空参数集；标注"待率定"的参数需按甲方实测历史资料联合率定后更新，率定记录（样本区间、目标函数、误差、版本号）将随率定报告归档并支持回退。
          </p>
        </Panel>
        <Panel pad={false}>
          <div className="border-b border-[var(--line)] p-3">
            <span className="label-caps">模型计算过程跟踪（每次重算留痕 · 保留最近20次）</span>
          </div>
          <div className="max-h-[320px] overflow-auto">
            <table className="w-full min-w-[680px]">
              <thead className="sticky top-0 bg-[var(--panel)]">
                <tr><Th>重算时间</Th><Th>触发方式</Th><Th>算法分支</Th><Th>输入摘要</Th><Th>24h均值(m³/s)</Th></tr>
              </thead>
              <tbody>
                {s.forecastRuns.map((r, i) => (
                  <tr key={i}>
                    <Td className="text-[var(--ink-faint)]">{r.at}</Td>
                    <Td mono={false}>{r.trigger}</Td>
                    <Td mono={false} className="text-[var(--cyan)]">{r.branch}</Td>
                    <Td mono={false} className="text-[var(--ink-dim)]">{r.input}</Td>
                    <Td>{r.avg24}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-[#141d33] p-3 text-[11px] text-[var(--ink-faint)]">
            每次预测的输入、算法分支与输出均值均如实记录，版本标识与实际运行分支一致，可逐条追溯复核。
          </p>
        </Panel>
      </div>

      <Panel pad={false}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] p-3">
          <span className="label-caps">预测结果评估（真实回测 · 对照 GB/T 22482，考核以四川电网两个细则官方数据为准）</span>
          <span className="rounded border border-[rgba(251,191,36,.4)] bg-[rgba(251,191,36,.08)] px-2 py-0.5 text-[10px] text-[var(--amber)]">
            达标前预测结果仅供研究参考，不作为生产调度与考核依据
          </span>
        </div>
        <div className="max-h-[300px] overflow-auto">
          <table className="w-full min-w-[760px]">
            <thead className="sticky top-0 bg-[var(--panel)]">
              <tr><Th>评估时间</Th><Th>预报对象</Th><Th>RMSE(m³/s)</Th><Th>MAPE(%)</Th><Th>合格率(%)</Th><Th>样本数</Th><Th>评定（目标≥85%）</Th></tr>
            </thead>
            <tbody>
              {s.evalRows.map((r, i) => (
                <tr key={i}>
                  <Td>{r.at}</Td>
                  <Td mono={false}>{r.target}</Td>
                  <Td>{r.samples > 0 ? r.rmse : '—'}</Td>
                  <Td>{r.samples > 0 ? r.mape : '—'}</Td>
                  <Td className={r.samples > 0 && r.pass < 85 ? 'text-[var(--red)]' : ''}>{r.samples > 0 ? r.pass : '—'}</Td>
                  <Td>{r.samples > 0 ? r.samples : '累积中'}</Td>
                  <Td mono={false}>
                    {r.samples === 0 ? (
                      <Pill color="var(--ink-faint)">待评估</Pill>
                    ) : r.pass >= 85 ? (
                      <Pill color="var(--mint)">达标</Pill>
                    ) : (
                      <Pill color="var(--red)">未达标</Pill>
                    )}
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[#141d33] p-3 text-[11px] leading-relaxed text-[var(--ink-faint)]">
          评估口径（已按甲方意见重构）：① 以当前生产分支模型对过去24h作同结构回测，与实测来水逐时一一配对，同一有效时刻不重复配对；② 全部有效样本纳入评估，不截取早期样本、不剔除新版本记录；③ 时标以测点实际测量时间为准，非系统取数时间；④ 许可误差按相对误差≤20%计合格（GB/T 22482 口径），RMSE=√(Σ(预测-实测)²/n)、MAPE=Σ|预测-实测|/实测/n×100%；⑤ 10天逐日评估随运行样本累积自动纳入，评估结果支持导出复算。
        </div>
      </Panel>

      <p className="text-[11px] leading-relaxed text-[var(--ink-faint)]">
        评估机制：预测值与实测来水逐时段比对，许可误差内计为合格；评估结果反馈至模型参数，实现滚动校正与迭代优化。全部预测历史与评估报告留存，支持按时间查询与不同时期准确率对比。精度未达合同与两个细则考核要求前，相关预报结果不得作为生产调度和考核依据。
      </p>
    </div>
  );
}
