import {
  CORE_PRIMITIVES,
  NAME_ALTERNATIVES,
  RD_ANSWERS,
  RISK_MATRIX,
  STEAL_VS_DROP,
} from '../data/rdSpec';
import { EXAMPLE_PRESETS } from '../sucrose/examples';
import { formatLineIR } from '../sucrose/syntax';
import { transpileToJS, transpileToPython } from '../sucrose/transpiler';

export function RdSpecView() {
  const nina = EXAMPLE_PRESETS[0];
  const ninaLineIr = formatLineIR(nina.program);
  const ninaPyShort = transpileToPython(nina.program).split('\n').slice(0, 32).join('\n') + '\n# ...';
  const ninaJsShort = transpileToJS(nina.program).split('\n').slice(0, 32).join('\n') + '\n// ...';

  return (
    <div className="max-w-[1160px] mx-auto px-5 md:px-8 py-10 space-y-14">
      <header className="space-y-3 border-b border-[#E5E7EB] pb-8 max-w-3xl">
        <p className="text-xs font-medium text-[#B45309]">
          Private R&amp;D specification · DeathAI Australia · 23 Dec 2026
        </p>
        <h1 className="font-display text-3xl md:text-5xl font-semibold tracking-tight text-[#111827]">
          What Sucrose1 should actually be
        </h1>
        <p className="text-base leading-relaxed text-[#4B5563]">
          Direct answers, concrete syntax, and blunt pushback on the parts most likely to break before you spend two weeks building it.
        </p>
      </header>

      {/* Sections 01–05 */}
      <div className="space-y-12">
        {RD_ANSWERS.map((sec) => (
          <section key={sec.id} className="grid grid-cols-1 md:grid-cols-12 gap-6 border-b border-[#E5E7EB] pb-12">
            <div className="md:col-span-4 space-y-2">
              <div className="font-mono text-xs text-[#6B7280] tabular-nums">{sec.number}</div>
              <h2 className="font-display text-2xl font-semibold text-[#111827] leading-snug">
                {sec.title}
              </h2>
              <p className="text-sm font-medium text-[#92400E]">{sec.verdict}</p>
            </div>
            <div className="md:col-span-8 space-y-4 text-[15px] leading-relaxed text-[#374151]">
              {sec.body.map((para, i) => (
                <p key={i}>{para}</p>
              ))}
              {sec.pushback && (
                <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg text-sm text-[#78350F]">
                  {sec.pushback}
                </div>
              )}

              {sec.id === 'primitives' && (
                <div className="pt-2 divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
                  {CORE_PRIMITIVES.map((p) => (
                    <div key={p.name} className="py-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <div className="sm:col-span-3 font-mono text-xs font-semibold text-[#111827]">
                        {p.name}
                      </div>
                      <div className="sm:col-span-3 text-xs font-medium text-[#4B5563]">
                        {p.role}
                      </div>
                      <div className="sm:col-span-6 text-sm text-[#374151]">{p.why}</div>
                    </div>
                  ))}
                </div>
              )}

              {sec.id === 'syntax' && (
                <div className="pt-2 space-y-4">
                  <div>
                    <h3 className="text-xs font-semibold text-[#111827] mb-1.5">Layer 1 · Plainspeak</h3>
                    <div className="p-4 bg-white border border-[#E5E7EB] rounded-lg text-sm text-[#111827]">
                      {nina.plainspeak}
                    </div>
                  </div>
                  <div>
                    <h3 className="text-xs font-semibold text-[#111827] mb-1.5">Layer 2 · Sucrose Line IR (flat, minimal punctuation)</h3>
                    <pre className="p-4 bg-[#0F172A] text-[#E2E8F0] rounded-lg text-xs font-mono overflow-x-auto code-scroll">
                      {ninaLineIr}
                    </pre>
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <div>
                      <h3 className="text-xs font-semibold text-[#111827] mb-1.5">Layer 3a · Python 3 output</h3>
                      <pre className="p-3.5 bg-[#111827] text-[#D1D5DB] rounded-lg text-[11.5px] font-mono overflow-x-auto code-scroll">
                        {ninaPyShort}
                      </pre>
                    </div>
                    <div>
                      <h3 className="text-xs font-semibold text-[#111827] mb-1.5">Layer 3b · JavaScript ESM output</h3>
                      <pre className="p-3.5 bg-[#111827] text-[#D1D5DB] rounded-lg text-[11.5px] font-mono overflow-x-auto code-scroll">
                        {ninaJsShort}
                      </pre>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        ))}

        {/* 06 Steal vs Drop */}
        <section className="space-y-5 border-b border-[#E5E7EB] pb-12">
          <div className="space-y-1">
            <div className="font-mono text-xs text-[#6B7280]">06</div>
            <h2 className="font-display text-2xl font-semibold text-[#111827]">
              What to steal vs. gatekeeper baggage to drop
            </h2>
          </div>
          <div className="overflow-x-auto bg-white border border-[#E5E7EB] rounded-xl">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#374151]">
                  <th className="py-3 px-4">Reference</th>
                  <th className="py-3 px-4">Steal this</th>
                  <th className="py-3 px-4">Drop this</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {STEAL_VS_DROP.map((row) => (
                  <tr key={row.source}>
                    <td className="py-3 px-4 font-medium text-[#111827] whitespace-nowrap">{row.source}</td>
                    <td className="py-3 px-4 text-[#166534]">{row.steal}</td>
                    <td className="py-3 px-4 text-[#4B5563]">{row.drop}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 07 Naming */}
        <section className="space-y-5 border-b border-[#E5E7EB] pb-12">
          <div className="space-y-1">
            <div className="font-mono text-xs text-[#6B7280]">07</div>
            <h2 className="font-display text-2xl font-semibold text-[#111827]">
              Name &amp; branding check
            </h2>
            <p className="text-sm text-[#4B5563]">
              Use Sucrose1 freely as the private codename. If you ever ship it publicly, drop the trailing &quot;1&quot; or pick a tighter word.
            </p>
          </div>
          <div className="divide-y divide-[#E5E7EB] border-t border-b border-[#E5E7EB]">
            {NAME_ALTERNATIVES.map((item) => (
              <div key={item.name} className="py-3.5 grid grid-cols-1 md:grid-cols-12 gap-2 items-baseline">
                <div className="md:col-span-3 font-display text-lg font-semibold text-[#111827]">
                  {item.name}
                </div>
                <div className="md:col-span-3 text-xs font-medium text-[#B45309]">{item.score}</div>
                <div className="md:col-span-6 text-sm text-[#374151]">{item.verdict}</div>
              </div>
            ))}
          </div>
        </section>

        {/* 08 Risks */}
        <section className="space-y-5">
          <div className="space-y-1">
            <div className="font-mono text-xs text-[#6B7280]">08</div>
            <h2 className="font-display text-2xl font-semibold text-[#111827]">
              Why this could fail &amp; how to dodge it
            </h2>
          </div>
          <div className="overflow-x-auto bg-white border border-[#E5E7EB] rounded-xl">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#E5E7EB] bg-[#F9FAFB] text-xs font-semibold text-[#374151]">
                  <th className="py-3 px-4">Failure mode</th>
                  <th className="py-3 px-4">Risk</th>
                  <th className="py-3 px-4">Mitigation built into v1</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3F4F6]">
                {RISK_MATRIX.map((r) => (
                  <tr key={r.risk}>
                    <td className="py-3 px-4 font-medium text-[#111827]">{r.risk}</td>
                    <td
                      className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${
                        r.severity === 'Fatal'
                          ? 'text-[#B91C1C]'
                          : r.severity === 'High'
                            ? 'text-[#92400E]'
                            : 'text-[#4B5563]'
                      }`}
                    >
                      {r.severity}
                    </td>
                    <td className="py-3 px-4 text-[#374151]">{r.fix}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
