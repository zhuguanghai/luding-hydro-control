import { useMemo, useState } from 'react';
import {
  Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { useSimState } from '../../hooks/useSim';
import { fmtHM, fmtDate } from '../../engine/sim';
import { exportCsv } from '../../engine/export';
import { audit } from '../../engine/auth';
import { Panel, SectionTitle, Td, Th } from '../../components/ui';
import { toast } from 'sonner';

const tipStyle = {
  contentStyle: { background: '#0c1220', border: '1px solid #1a2540', borderRadius: 4, fontSize: 12 },
  labelStyle: { color: '#7d8ca8', fontFamily: 'JetBrains Mono' },
  itemStyle: { fontFamily: 'JetBrains Mono' },
};

type Range = 12 | 24 | 36 | 72;

/* 墨迹风格天气现象图标（纯文字符号 + 颜色映射） */
export function PhenIcon({ phen, size = 20 }: { phen: string; size?: number }) {
  const conf: Record<string, { icon: string; color: string }> = {
    晴: { icon: '☀', color: '#fbbf24' },
    多云: { icon: '⛅', color: '#9fc5e8' },
    阴: { icon: '☁', color: '#8b9bb8' },
    阵雨: { icon: '🌦', color: '#67e8f9' },
    小雨: { icon: '🌧', color: '#22d3ee' },
    中雨: { icon: '🌧', color: '#38bdf8' },
    大雨: { icon: '⛈', color: '#818cf8' },
    '中到大雨': { icon: '⛈', color: '#818cf8' },
  };
  const c = conf[phen] ?? conf['多云'];
  return (
    <span className="inline-flex items-center justify-center" style={{ fontSize: size, lineHeight: 1, filter: `drop-shadow(0 0 6px ${c.color}66)` }} title={phen}>
      {c.icon}
    </span>
  );
}

function popColor(pop: number) {
  if (pop >= 80) return 'var(--red)';
  if (pop >= 60) return 'var(--amber)';
  if (pop >= 40) return 'var(--cyan)';
  return 'var(--ink-faint)';
}

export default function Weather() {
  const s = useSimState();
  const [range, setRange] = useState<Range>(24);
  const [listRange, setListRange] = useState<15 | 45>(15);

  const detail = useMemo(() => {
    return s.weatherHourly.filter((_, i) => i % 3 === 0).slice(0, range / 3);
  }, [s.weatherHourly, range]);

  const d0 = s.weatherDaily[0];
  const wetDays45 = s.weatherDaily.filter((d) => d.rain >= 10);
  const rain45 = s.weatherDaily.reduce((a, b) => a + b.rain, 0);

  const exportGrid = () => {
    exportCsv(
      `流域网格气象实况_${fmtDate(Date.now())}.csv`,
      '流域网格气象实况报表（9×9km格点 + 既有雨量站）',
      ['格点', '经度', '纬度', '代表面积(km²)', '当日累计雨量(mm)', '气温(℃)', '相对湿度(%)', '风速(m/s)', '总云量(%)', '辐照(W/m²·估算)', '数据类别', '关联雨量站', '更新时间(北京时间)'],
      s.weatherGrid.map((c) => [c.name, c.lon, c.lat, c.area, c.rain, c.temp, c.humidity, c.wind, c.cloud, c.solar, c.kind, c.station, c.updatedAt]),
      `流域面平均雨量 ${s.basinRain} mm（面积加权）；辐照为估算值；黄金坪等雨量站历史恒定异常数据已复核校准`,
    );
    audit('导出气象报表', '流域网格气象实况CSV');
    toast.success('网格实况报表已导出（中文字段 · UTF-8）');
  };
  const export45 = () => {
    exportCsv(
      `45天逐日气象预报_${fmtDate(Date.now())}.csv`,
      '未来45天逐日气象预报报表（全要素）',
      ['日期', '天气现象(白天转夜间)', '最高气温(℃)', '最低气温(℃)', '降水概率(%)', '降雨量(mm)', '总云量(%)', '风速(m/s)', '风向风力', '相对湿度(%)', 'AQI', '日出', '日落', '可信度', '数据来源'],
      s.weatherDaily.map((d) => [d.date, `${d.phenDay}转${d.phenNight}`, d.tMax, d.tMin, d.pop, d.rain, d.cloud, d.wind, `${d.windDir}${d.windLevel}`, d.humidity, `${d.aqi} ${d.aqiText}`, d.sunrise, d.sunset, d.confidence, d.source]),
      '第1~33天为智能网格预报（GFS/墨迹同源），第34~45天为统计推算（气候常年值+趋势扰动）；15天以外为趋势参考，不作为调度决策直接依据',
    );
    audit('导出气象报表', '45天逐日气象预报CSV');
    toast.success('45天预报报表已导出（中文字段 · UTF-8）');
  };
  const export240 = () => {
    exportCsv(
      `240小时气象预报_${fmtDate(Date.now())}.csv`,
      '未来240小时气象预报报表（前90h逐时 / 90-144h逐3h / 144-240h逐6h）',
      ['预报时间(北京时间)', '时距(h)', '降雨量(mm)', '温度(℃)', '湿度(%)', '风速(m/s)', '总云量(%)', '辐照(W/m²·估算)', '数据来源'],
      s.weatherHourly.map((w) => [`${fmtDate(w.t)} ${fmtHM(w.t)}`, w.step, w.rain, w.temp, w.humidity, w.wind, w.cloud, w.solar, w.source]),
      '144-240h后段为逐6h趋势外推（程序生成），非气象机构发布产品；辐照为估算值',
    );
    audit('导出气象报表', '240小时气象预报CSV');
    toast.success('240小时预报报表已导出（中文字段 · UTF-8）');
  };

  return (
    <div className="rise-in space-y-4">
      <div>
        <h2 className="text-[18px] font-bold">气象数据模块</h2>
        <p className="mt-1 text-[12px] text-[var(--ink-dim)]">
          流域网格化气象数据（9×9km · 6 格点 + 既有雨量站）· 实况每120min采集 · 网格预报每日≥2次 · <span className="text-[var(--cyan)]">45天中长期逐日预报（全要素：气温/降雨/总云量/风速）</span> · 外网→安全II区穿透通道（电力二次安防合规）· <span className="text-[var(--amber)]">实况 / 机构预报 / 统计推算 / 程序生成 分类标注</span>
        </p>
      </div>

      {/* 今日天气 banner（墨迹风格） */}
      {d0 && (
        <Panel className="relative overflow-hidden !p-0">
          <div className="pointer-events-none absolute inset-0 opacity-40" style={{ background: 'radial-gradient(600px 180px at 18% 0%, rgba(34,211,238,.14), transparent 65%)' }} />
          <div className="relative flex flex-wrap items-center gap-x-8 gap-y-4 p-4">
            <div className="flex items-center gap-4">
              <PhenIcon phen={d0.phenDay} size={46} />
              <div>
                <div className="num text-[34px] font-bold leading-none text-[var(--ink)]">
                  {s.temp.toFixed(0)}<span className="text-[16px] text-[var(--ink-faint)]">℃</span>
                </div>
                <div className="mt-1 text-[12px] text-[var(--ink-dim)]">
                  {d0.phenDay}转{d0.phenNight} · {d0.tMin}~{d0.tMax}℃
                </div>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[12px] sm:grid-cols-3">
              <NowItem k="相对湿度" v={`${s.humidity}%`} />
              <NowItem k="风向风力" v={`${d0.windDir}${d0.windLevel}`} />
              <NowItem k="空气质量" v={`${d0.aqi} ${d0.aqiText}`} color={d0.aqi <= 50 ? 'var(--mint)' : 'var(--amber)'} />
              <NowItem k="降水概率" v={`${d0.pop}%`} color={popColor(d0.pop)} />
              <NowItem k="日出日落" v={`${d0.sunrise} / ${d0.sunset}`} />
              <NowItem k="风速" v={`${s.wind.toFixed(1)} m/s`} />
            </div>
            <div className="ml-auto grid grid-cols-3 gap-3 text-center">
              <MiniStat label="未来24h雨量" v={`${s.rain24h.toFixed(1)}`} unit="mm" color="var(--cyan)" />
              <MiniStat label="45天累计降雨" v={rain45.toFixed(0)} unit="mm" color="var(--cyan)" />
              <MiniStat label="≥10mm雨日" v={String(wetDays45.length)} unit="天" color={wetDays45.length >= 5 ? 'var(--amber)' : 'var(--mint)'} />
            </div>
          </div>
        </Panel>
      )}

      {/* 流域网格气象实况（9×9km 格点 + 既有雨量站） */}
      <Panel pad={false}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] p-3">
          <span className="label-caps">流域网格气象实况（9×9km 格点 + 既有雨量站 · 覆盖 1241 km²）</span>
          <div className="flex items-center gap-3">
            <span className="text-[11px] text-[var(--ink-dim)]">面平均雨量 <b className="num text-[14px] text-[var(--cyan)]">{s.basinRain} mm</b>（面积加权）</span>
            <button onClick={exportGrid} className="rounded border border-[var(--line)] px-2.5 py-1 text-[11px] text-[var(--ink-dim)] hover:border-[var(--cyan)] hover:text-[var(--cyan)]">导出网格实况CSV</button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1240px]">
            <thead>
              <tr>
                <Th>格点</Th><Th>经纬度</Th><Th>面积(km²)</Th><Th>当日雨量(mm)</Th><Th>气温(℃)</Th><Th>湿度(%)</Th><Th>风速(m/s)</Th><Th>总云量(%)</Th><Th>辐照(W/m²)</Th><Th>数据类别</Th><Th>关联雨量站</Th><Th>更新时间</Th>
              </tr>
            </thead>
            <tbody>
              {s.weatherGrid.map((c) => (
                <tr key={c.id} className="hover:bg-[rgba(17,26,43,.5)]">
                  <Td mono={false} className="text-[var(--cyan)]">{c.name}</Td>
                  <Td>{c.lon.toFixed(2)}°E {c.lat.toFixed(2)}°N</Td>
                  <Td>{c.area}</Td>
                  <Td className={c.rain >= 10 ? 'text-[var(--cyan)]' : ''}>{c.rain}</Td>
                  <Td>{c.temp}</Td>
                  <Td>{c.humidity}</Td>
                  <Td>{c.wind}</Td>
                  <Td>{c.cloud}</Td>
                  <Td>{c.solar}<span className="ml-1 text-[9px] text-[var(--amber)]">估算</span></Td>
                  <Td mono={false}>{c.kind}</Td>
                  <Td mono={false} className="text-[var(--ink-dim)]">{c.station}</Td>
                  <Td className="text-[var(--ink-faint)]">{c.updatedAt}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-[#141d33] p-3 text-[11px] leading-relaxed text-[var(--ink-faint)]">
          数据类别区分：格点实况（气象机构 9×9km 网格产品）与雨量站实测（电站既有雨量站联动），辐照为程序估算值并单独标注，不与实测混用。
          黄金坪雨量站历史长期恒定异常值（3633.5mm）已复核剔除，现展示经校准的当日累计雨量；面平均雨量按格点代表面积加权，作为来水预测产流输入。
        </div>
      </Panel>

      {/* 45天墨迹风格逐日预报 */}
      <Panel pad={false}>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] p-3">
          <span className="label-caps">未来45天逐日预报（墨迹天气同源 · 全国智能网格预报）</span>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 text-[10px] text-[var(--ink-faint)]">
              <i className="inline-block h-2 w-2 rounded-full" style={{ background: 'var(--mint)' }} /> 7天内可信度高
              <i className="ml-2 inline-block h-2 w-2 rounded-full" style={{ background: 'var(--amber)' }} /> 8-15天中
              <i className="ml-2 inline-block h-2 w-2 rounded-full" style={{ background: 'var(--ink-faint)' }} /> 15天外趋势参考
            </span>
            <div className="flex gap-1">
              {([15, 45] as const).map((r) => (
                <button
                  key={r}
                  onClick={() => setListRange(r)}
                  className={`rounded px-2.5 py-1 text-[11px] ${listRange === r ? 'bg-[rgba(34,211,238,.12)] text-[var(--cyan)]' : 'text-[var(--ink-faint)]'}`}
                >
                  {r}天
                </button>
              ))}
            </div>
          </div>
        </div>
        {/* 温度趋势 */}
        <div className="border-b border-[#141d33] px-2 pt-3">
          <div className="h-[110px]">
            <ResponsiveContainer>
              <ComposedChart data={s.weatherDaily.slice(0, listRange)} margin={{ top: 4, right: 10, bottom: 0, left: -22 }}>
                <XAxis dataKey="date" tick={{ fontSize: 9, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} interval={listRange === 45 ? 4 : 1} />
                <YAxis domain={['dataMin - 3', 'dataMax + 3']} tick={{ fontSize: 9, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
                <Tooltip {...tipStyle} />
                <Area type="monotone" dataKey={(d) => [d.tMin, d.tMax]} name="气温区间" stroke="none" fill="#fbbf24" fillOpacity={0.1} isAnimationActive={false} />
                <Line type="monotone" dataKey="tMax" name="最高温(℃)" stroke="#f87171" strokeWidth={1.5} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="tMin" name="最低温(℃)" stroke="#38bdf8" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
        {/* 逐日卡片横滚 */}
        <div className="overflow-x-auto">
          <div className="flex min-w-max">
            {s.weatherDaily.slice(0, listRange).map((d, i) => (
              <div
                key={d.date + i}
                className={`w-[86px] shrink-0 border-r border-[#141d33] px-2 py-2.5 text-center ${d.rain >= 10 ? 'bg-[rgba(34,211,238,.06)]' : ''}`}
              >
                <div className="num text-[10px] text-[var(--ink-faint)]">{i === 0 ? '今天' : i === 1 ? '明天' : d.date}</div>
                <div className="my-1 flex justify-center"><PhenIcon phen={d.phenDay} size={22} /></div>
                <div className="text-[11px] text-[var(--ink)]">{d.phenDay}</div>
                <div className="num mt-1 text-[11px]"><span className="text-[#f87171]">{d.tMax}°</span><span className="mx-0.5 text-[var(--ink-faint)]">/</span><span className="text-[#38bdf8]">{d.tMin}°</span></div>
                <div className="num mt-1 text-[10px]" style={{ color: popColor(d.pop) }}>💧{d.pop}%</div>
                <div className="num text-[10px] text-[var(--ink-faint)]">{d.rain > 0 ? `${d.rain}mm` : '—'}</div>
                <div className="mt-1 text-[9px] text-[var(--ink-faint)]">{d.windDir}{d.windLevel}</div>
                <div className="mt-1">
                  <span
                    className="inline-block rounded-sm px-1 py-px text-[9px]"
                    style={{
                      color: d.confidence === '高' ? 'var(--mint)' : d.confidence === '中' ? 'var(--amber)' : 'var(--ink-faint)',
                      background: d.confidence === '高' ? 'rgba(52,211,153,.1)' : d.confidence === '中' ? 'rgba(251,191,36,.1)' : 'rgba(125,140,168,.1)',
                    }}
                  >
                    {d.confidence === '高' ? '可信度高' : d.confidence === '中' ? '可信度中' : '趋势参考'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <Panel>
        <SectionTitle right={<span className="num text-[10px] text-[var(--ink-faint)]">前90h逐时 / 90-144h逐3h / 144-240h逐6h</span>}>
          240小时气象预报
        </SectionTitle>
        <div className="h-[240px]">
          <ResponsiveContainer>
            <ComposedChart data={s.weatherHourly} margin={{ top: 6, right: 4, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="#141d33" vertical={false} />
              <XAxis dataKey="t" tickFormatter={(t) => `${fmtDate(Number(t)).slice(5)} ${fmtHM(Number(t))}`} tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={{ stroke: '#1a2540' }} minTickGap={90} />
              <YAxis yAxisId="r" tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="t" orientation="right" domain={[0, 30]} tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
              <Tooltip {...tipStyle} labelFormatter={(t) => `${fmtDate(Number(t))} ${fmtHM(Number(t))}`} />
              <Bar yAxisId="r" dataKey="rain" name="降雨量(mm)" fill="#22d3ee" fillOpacity={0.75} isAnimationActive={false} />
              <Line yAxisId="t" type="monotone" dataKey="temp" name="温度(℃)" stroke="#fbbf24" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              <Line yAxisId="t" type="monotone" dataKey="humidity" name="湿度(%)" stroke="#34d399" strokeWidth={1} dot={false} strokeDasharray="4 3" isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      <Panel>
        <SectionTitle>45天降雨-气温耦合过程线（径流预报输入）</SectionTitle>
        <div className="h-[210px]">
          <ResponsiveContainer>
            <ComposedChart data={s.weatherDaily} margin={{ top: 6, right: 4, bottom: 0, left: -16 }}>
              <CartesianGrid stroke="#141d33" vertical={false} />
              <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={{ stroke: '#1a2540' }} minTickGap={30} />
              <YAxis yAxisId="r" tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
              <YAxis yAxisId="t" orientation="right" domain={[0, 32]} tick={{ fontSize: 10, fill: '#4d5b76', fontFamily: 'JetBrains Mono' }} tickLine={false} axisLine={false} />
              <Tooltip {...tipStyle} />
              <Bar yAxisId="r" dataKey="rain" name="降雨量(mm)" fill="#22d3ee" fillOpacity={0.75} isAnimationActive={false} />
              <Line yAxisId="t" type="monotone" dataKey="tMax" name="最高温(℃)" stroke="#f87171" strokeWidth={1.4} dot={false} isAnimationActive={false} />
              <Line yAxisId="t" type="monotone" dataKey="tMin" name="最低温(℃)" stroke="#34d399" strokeWidth={1.4} dot={false} isAnimationActive={false} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </Panel>

      {/* 45天明细表（全要素 + 数据来源） */}
      <Panel pad={false}>
        <div className="flex items-center justify-between border-b border-[var(--line)] p-3">
          <span className="label-caps">45天逐日预报明细（全要素：气温 / 降雨 / 总云量 / 风速 / 湿度 / AQI）</span>
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-[var(--ink-faint)]">1~33天 智能网格预报 · 34~45天 统计推算（已分段标注）</span>
            <button onClick={export45} className="rounded border border-[var(--line)] px-2.5 py-1 text-[11px] text-[var(--ink-dim)] hover:border-[var(--cyan)] hover:text-[var(--cyan)]">导出45天CSV</button>
          </div>
        </div>
        <div className="max-h-[320px] overflow-auto">
          <table className="w-full min-w-[1360px]">
            <thead className="sticky top-0 bg-[var(--panel)]">
              <tr>
                <Th>日期</Th><Th>天气现象</Th><Th>气温(℃)</Th><Th>降水概率</Th><Th>降雨量(mm)</Th><Th>总云量(%)</Th><Th>风速(m/s)</Th><Th>风向风力</Th><Th>湿度(%)</Th><Th>AQI</Th><Th>日出/日落</Th><Th>可信度</Th><Th>数据来源</Th>
              </tr>
            </thead>
            <tbody>
              {s.weatherDaily.map((d, i) => (
                <tr key={d.date + i} className={d.rain >= 10 ? 'bg-[rgba(34,211,238,.05)]' : ''}>
                  <Td>{i === 0 ? '今天' : i === 1 ? '明天' : d.date}</Td>
                  <Td mono={false}>
                    <span className="inline-flex items-center gap-1.5">
                      <PhenIcon phen={d.phenDay} size={15} />
                      {d.phenDay}转{d.phenNight}
                    </span>
                  </Td>
                  <Td><span className="text-[#f87171]">{d.tMax}</span> / <span className="text-[#38bdf8]">{d.tMin}</span></Td>
                  <Td><span style={{ color: popColor(d.pop) }}>{d.pop}%</span></Td>
                  <Td className={d.rain >= 10 ? 'text-[var(--cyan)]' : ''}>{d.rain > 0 ? d.rain : '—'}</Td>
                  <Td>{d.cloud}</Td>
                  <Td>{d.wind}</Td>
                  <Td mono={false}>{d.windDir}{d.windLevel}</Td>
                  <Td>{d.humidity}</Td>
                  <Td mono={false}><span style={{ color: d.aqi <= 50 ? 'var(--mint)' : d.aqi <= 100 ? 'var(--amber)' : 'var(--red)' }}>{d.aqi} {d.aqiText}</span></Td>
                  <Td>{d.sunrise} / {d.sunset}</Td>
                  <Td mono={false}><span style={{ color: d.confidence === '高' ? 'var(--mint)' : d.confidence === '中' ? 'var(--amber)' : 'var(--ink-faint)' }}>{d.confidence}</span></Td>
                  <Td mono={false} className={d.source.startsWith('统计') ? 'text-[var(--amber)]' : 'text-[var(--ink-faint)]'}>{d.source}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <Panel pad={false}>
        <div className="flex items-center justify-between border-b border-[var(--line)] p-3">
          <span className="label-caps">逐时段预报明细（时距与数据来源逐行标注）</span>
          <div className="flex items-center gap-2">
            <button onClick={export240} className="rounded border border-[var(--line)] px-2.5 py-1 text-[11px] text-[var(--ink-dim)] hover:border-[var(--cyan)] hover:text-[var(--cyan)]">导出240hCSV</button>
            {([12, 24, 36, 72] as Range[]).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`rounded px-2.5 py-1 text-[11px] ${range === r ? 'bg-[rgba(34,211,238,.12)] text-[var(--cyan)]' : 'text-[var(--ink-faint)]'}`}
              >
                {r}h
              </button>
            ))}
          </div>
        </div>
        <div className="max-h-[340px] overflow-auto">
          <table className="w-full min-w-[980px]">
            <thead className="sticky top-0 bg-[var(--panel)]">
              <tr>
                <Th>预报时间</Th><Th>时距(h)</Th><Th>降雨量(mm)</Th><Th>温度(℃)</Th><Th>湿度(%)</Th><Th>风速(m/s)</Th><Th>总云量(%)</Th><Th>辐照(W/m²)</Th><Th>数据来源</Th>
              </tr>
            </thead>
            <tbody>
              {detail.map((w) => (
                <tr key={w.t} className={w.rain > 0.5 ? 'bg-[rgba(34,211,238,.05)]' : ''}>
                  <Td>{fmtDate(w.t)} {fmtHM(w.t)}</Td>
                  <Td>{w.step}</Td>
                  <Td className={w.rain > 0.5 ? 'text-[var(--cyan)]' : ''}>{w.rain}</Td>
                  <Td>{w.temp}</Td>
                  <Td>{w.humidity}</Td>
                  <Td>{w.wind}</Td>
                  <Td>{w.cloud}</Td>
                  <Td>{w.solar}<span className="ml-1 text-[9px] text-[var(--amber)]">估算</span></Td>
                  <Td mono={false} className={w.source.includes('程序生成') ? 'text-[var(--amber)]' : 'text-[var(--ink-faint)]'}>{w.source}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <p className="text-[11px] leading-relaxed text-[var(--ink-faint)]">
        数据类别管理：全站气象数据按「实况 / 机构预报 / 统计推算 / 程序生成」四类标注，逐行可溯源，避免混用。240h 预报按合同层次组织（前90h逐时、90-144h逐3h、144-240h逐6h），其中144h后段为程序趋势外推，已明确标识非机构产品；45天预报第34天起为统计推算（气候常年值+趋势扰动）；辐照统一为估算口径。预报数据随时间推进自动更新覆盖，历史实况长期入库，支持按时间/区域查询与业务报表导出；15天以外为气候趋势参考，不作为调度决策直接依据。
      </p>
    </div>
  );
}

function NowItem({ k, v, color }: { k: string; v: string; color?: string }) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-[var(--ink-faint)]">{k}</span>
      <span className="num text-[var(--ink)]" style={color ? { color } : undefined}>{v}</span>
    </div>
  );
}

function MiniStat({ label, v, unit, color }: { label: string; v: string; unit: string; color: string }) {
  return (
    <div className="rounded border border-[#141d33] bg-[rgba(5,8,16,.4)] px-3 py-2">
      <div className="label-caps mb-1 !text-[9px]">{label}</div>
      <div className="num text-[17px] font-bold" style={{ color }}>
        {v}<span className="ml-0.5 text-[10px] font-normal text-[var(--ink-faint)]">{unit}</span>
      </div>
    </div>
  );
}
