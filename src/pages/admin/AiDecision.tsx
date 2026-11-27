import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { engine, fmtDate, fmtHM, MODE_LABEL } from '../../engine/sim';
import { useSimState } from '../../hooks/useSim';
import { Led, Panel, Pill, SectionTitle } from '../../components/ui';
import { toast } from 'sonner';

const SCENES = [
  { key: 'flood', icon: '🌊', title: '防汛预泄方案', desc: '结合45天降雨预报，给出汛前预泄与洪峰拦蓄方案' },
  { key: 'power', icon: '⚡', title: '发电优化空间', desc: '分析未来24h出力曲线，给出机组最优组合建议' },
  { key: 'gate', icon: '🚪', title: '闸位操作研判', desc: '按当前工况给出泄洪闸开度与分步操作步骤' },
  { key: 'report', icon: '📋', title: '生成本班决策报告', desc: '汇总水情/气象/调度/风险，一键生成决策报告' },
] as const;

export default function AiDecision() {
  const s = useSimState();
  const nav = useNavigate();
  const llm = s.llm;
  const [input, setInput] = useState('');
  const scrollRef = useRef<HTMLDivElement>(null);

  const lastMsgText = llm.msgs.length ? llm.msgs[llm.msgs.length - 1].text : '';
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [llm.msgs.length, lastMsgText]);

  const send = () => {
    const q = input.trim();
    if (!q) return;
    setInput('');
    engine.llmAsk(q);
  };

  const runAction = (run: string) => {
    if (run === 'applyRecommendation') { engine.applyRecommendation(); toast.success('已执行 AI 闸位建议'); }
    else if (run === 'genReport') { engine.genLlmReport(); toast.success('决策报告已生成（右侧栏查看）'); }
    else if (run === 'navWeather') nav('/admin/weather');
    else if (run === 'navDispatch') nav('/admin/dispatch');
  };

  return (
    <div className="rise-in space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-[18px] font-bold">大模型决策模块</h2>
          <p className="mt-1 text-[12px] text-[var(--ink-dim)]">
            {llm.model} · {llm.version} · 全量接入实时水情/气象预报/来水预测/调度推演 · 数据不出安全II区
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Pill color={llm.status === '在线' ? 'var(--mint)' : 'var(--cyan)'} pulse>
            {llm.status === '在线' ? '● 模型在线' : '◌ 推理中…'}
          </Pill>
          <Pill color="var(--cyan)">累计调用 {llm.calls} 次</Pill>
          <Pill color="var(--ink-dim)">平均时延 {llm.avgLatency}</Pill>
          <Pill color="var(--ink-dim)">Token {(llm.tokens / 1000).toFixed(1)}k</Pill>
        </div>
      </div>

      {/* 快捷场景卡 */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {SCENES.map((sc) => (
          <button
            type="button"
            key={sc.key}
            onClick={() => {
              engine.llmQuick(sc.key);
              toast.success(`已提交「${sc.title}」分析请求`);
            }}
            className="panel scanlines group p-3.5 text-left transition-colors hover:border-[rgba(34,211,238,.45)]"
          >
            <div className="flex items-center gap-2.5">
              <span className="text-[22px]" style={{ filter: 'drop-shadow(0 0 8px rgba(34,211,238,.4))' }}>{sc.icon}</span>
              <span className="text-[13px] font-semibold text-[var(--ink)] group-hover:text-[var(--cyan)]">{sc.title}</span>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-[var(--ink-faint)]">{sc.desc}</p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-3 xl:grid-cols-[1fr_400px]">
        {/* 对话区 */}
        <Panel pad={false} className="flex min-h-[560px] flex-col">
          <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
            <span className="label-caps">调度问策对话（RAG 实时数据增强）</span>
            <span className="num text-[10px] text-[var(--ink-faint)]">{fmtDate(s.now)} {fmtHM(s.now)} · 工况：{MODE_LABEL[s.mode]}</span>
          </div>
          <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto p-4" style={{ maxHeight: 560 }}>
            {llm.msgs.map((m, i) => (
              <div key={i} className={m.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                <div
                  className={`max-w-[82%] rounded border px-3.5 py-2.5 text-[12.5px] leading-relaxed ${
                    m.role === 'user'
                      ? 'border-[rgba(34,211,238,.35)] bg-[rgba(34,211,238,.1)] text-[var(--ink)]'
                      : 'border-[var(--line)] bg-[rgba(5,8,16,.5)] text-[var(--ink-dim)]'
                  }`}
                >
                  {m.role === 'assistant' && (
                    <div className="mb-1.5 flex items-center gap-1.5 text-[10px] text-[var(--cyan)]">
                      <Led color="var(--cyan)" /> LD-HydroLLM
                      {m.streaming && <span className="text-[var(--ink-faint)]">正在推理生成…</span>}
                    </div>
                  )}
                  <p className="whitespace-pre-wrap">{m.text}{m.streaming && <span className="animate-pulse text-[var(--cyan)]">▌</span>}</p>
                  {m.refs && !m.streaming && (
                    <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-[#141d33] pt-2">
                      <span className="text-[9.5px] text-[var(--ink-faint)]">引用实时数据：</span>
                      {m.refs.map((r) => (
                        <span key={r.label} className="rounded-sm border border-[#1a2540] bg-[rgba(12,18,32,.6)] px-1.5 py-0.5 text-[9.5px] text-[var(--ink-dim)]">
                          {r.label} <b className="num text-[var(--cyan)]">{r.value}</b>
                        </span>
                      ))}
                    </div>
                  )}
                  {m.actions && !m.streaming && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      {m.actions.map((a) => (
                        <button
                          key={a.label}
                          onClick={() => runAction(a.run)}
                          className="rounded bg-[rgba(34,211,238,.14)] px-2.5 py-1 text-[10.5px] font-medium text-[var(--cyan)] transition-colors hover:bg-[rgba(34,211,238,.26)]"
                        >
                          {a.label} →
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="border-t border-[var(--line)] p-3">
            <div className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && send()}
                placeholder="询问：降雨影响 / 水位趋势 / 闸位调整 / 发电优化 / 风险扫描…"
                className="flex-1 rounded border border-[var(--line)] bg-[rgba(5,8,16,.6)] px-3 py-2.5 text-[12.5px] outline-none placeholder:text-[var(--ink-faint)] focus:border-[var(--cyan)]"
              />
              <button
                type="button"
                onClick={send}
                className="rounded bg-[rgba(34,211,238,.16)] px-5 py-2.5 text-[12.5px] font-semibold text-[var(--cyan)] transition-colors hover:bg-[rgba(34,211,238,.3)]"
              >
                发送
              </button>
            </div>
            <p className="mt-1.5 text-[10px] text-[var(--ink-faint)]">
              大模型回答由本地部署模型生成，已注入实时水情/气象/调度上下文；重大操作（闸位执行等）需运行人员确认后生效。
            </p>
          </div>
        </Panel>

        {/* 决策报告栏 */}
        <div className="space-y-3">
          <Panel pad={false}>
            <div className="flex items-center justify-between border-b border-[var(--line)] px-4 py-3">
              <span className="label-caps">决策报告（{llm.reports.length}）</span>
              <button
                onClick={() => { engine.genLlmReport(); toast.success('决策报告已生成'); }}
                className="rounded bg-[rgba(34,211,238,.12)] px-3 py-1.5 text-[11px] font-medium text-[var(--cyan)] transition-colors hover:bg-[rgba(34,211,238,.22)]"
              >
                立即生成报告
              </button>
            </div>
            <div className="max-h-[560px] space-y-2.5 overflow-y-auto p-3">
              {llm.reports.length === 0 && (
                <div className="rounded border border-dashed border-[var(--line)] px-3 py-8 text-center text-[11.5px] leading-relaxed text-[var(--ink-faint)]">
                  暂无报告<br />点击「立即生成报告」或场景卡「生成本班决策报告」
                </div>
              )}
              {llm.reports.map((r) => (
                <details key={r.id} className="group rounded border border-[#141d33] bg-[rgba(5,8,16,.45)]" open={llm.reports[0].id === r.id}>
                  <summary className="cursor-pointer list-none px-3 py-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-[var(--ink)] group-open:text-[var(--cyan)]">{r.title}</span>
                      <Pill color="var(--cyan)">{r.scene}</Pill>
                    </div>
                    <div className="num mt-1 text-[10px] text-[var(--ink-faint)]">{r.id} · {r.at}</div>
                  </summary>
                  <div className="space-y-2 border-t border-[#141d33] px-3 py-2.5">
                    {r.content.map((c, i) => (
                      <p key={i} className="text-[11.5px] leading-relaxed text-[var(--ink-dim)]">{c}</p>
                    ))}
                    <button
                      onClick={() => {
                        navigator.clipboard?.writeText(`${r.title}\n${r.content.join('\n')}`).then(() => toast.success('报告全文已复制，可粘贴导出'));
                      }}
                      className="rounded border border-[var(--line)] px-2.5 py-1 text-[10.5px] text-[var(--ink-dim)] transition-colors hover:border-[var(--cyan)] hover:text-[var(--cyan)]"
                    >
                      复制全文导出
                    </button>
                  </div>
                </details>
              ))}
            </div>
          </Panel>

          <Panel>
            <SectionTitle>模型运行状态</SectionTitle>
            <div className="space-y-2.5 text-[12px]">
              <Row k="部署形态" v="本地化 32B（安全II区 GPU 节点）" />
              <Row k="上下文接入" v="水情·气象45天·来水预测·调度推演·告警" />
              <Row k="检索增强(RAG)" v="防汛预案 / 调度规程 / 设备台账 向量库" />
              <Row k="输出约束" v="重大操作人工确认制 · 全程留痕可审计" />
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <MiniKpi label="今日调用" v={String(llm.calls)} />
                <MiniKpi label="平均时延" v={llm.avgLatency} />
                <MiniKpi label="Token消耗" v={`${(llm.tokens / 1000).toFixed(1)}k`} />
              </div>
            </div>
          </Panel>
        </div>
      </div>

      <p className="text-[11px] leading-relaxed text-[var(--ink-faint)]">
        安全说明：模型部署于安全II区 GPU 服务器，训练与推理数据均不出区；回答中引用的实时数据来自本系统数据引擎，决策报告与问答记录全部入库 llm_decision_log 表留存审计。
      </p>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="shrink-0 text-[var(--ink-faint)]">{k}</span>
      <span className="text-right text-[var(--ink)]">{v}</span>
    </div>
  );
}

function MiniKpi({ label, v }: { label: string; v: string }) {
  return (
    <div className="rounded border border-[#141d33] bg-[rgba(5,8,16,.4)] px-2 py-2">
      <div className="label-caps mb-1 !text-[9px]">{label}</div>
      <div className="num text-[16px] font-bold text-[var(--cyan)]">{v}</div>
    </div>
  );
}
