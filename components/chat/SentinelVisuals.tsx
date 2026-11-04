'use client';

import React from 'react';
import Link from 'next/link';
import { PhoneCall, ArrowUpRight } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export interface VisualChartSeries {
  key: string;
  label: string;
}

export interface VisualItem {
  type: string;
  title: string;
  x?: string;
  series?: VisualChartSeries[];
  data?: Record<string, string | number>[];
  columns?: string[];
  rows?: (string | number)[][];
  caption?: string;
  unit?: string;
}

export interface SentinelBotData {
  summary?: string;
  risk_badge?: 'Safe' | 'Watch' | 'Warning' | 'Critical';
  kpis?: Array<{
    label: string;
    value: string | number;
    unit?: string;
    delta?: string;
    trend?: string;
  }>;
  visuals?: VisualItem[];
  insights?: string[];
  emergency_hotlines?: Array<{
    name: string;
    number: string;
    description?: string;
  }>;
  links?: Array<{
    label: string;
    route: string;
  }>;
  followups?: string[];
  confidence_notes?: string;
}

interface SentinelVisualsProps {
  data: SentinelBotData;
  onFollowupClick: (q: string) => void;
}

export function SentinelVisuals({ data, onFollowupClick }: SentinelVisualsProps) {
  const badgeColors: Record<string, string> = {
    Safe: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    Watch: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    Warning: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
    Critical: 'bg-red-500/20 text-red-300 border-red-500/40'
  };

  return (
    <div className="space-y-3.5 text-xs">
      {/* 1. Risk Level Badge */}
      {data.risk_badge && (
        <div className="flex items-center gap-2">
          <span
            className={`px-2.5 py-1 rounded-full border font-bold text-xs uppercase tracking-wider ${
              badgeColors[data.risk_badge] || badgeColors.Safe
            }`}
          >
            ● {data.risk_badge} Status
          </span>
        </div>
      )}

      {/* 2. KPI Cards */}
      {data.kpis && data.kpis.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          {data.kpis.map((kpi, idx) => (
            <div key={idx} className="bg-[#0D2227] p-2.5 rounded-xl border border-teal-800/40">
              <span className="text-gray-400 block text-[11px]">{kpi.label}</span>
              <span className="text-base font-bold text-white mt-0.5 block">
                {kpi.value} <span className="text-xs text-teal-300 font-normal">{kpi.unit}</span>
              </span>
              {kpi.delta && <span className="text-[10px] text-teal-400 mt-1 block">{kpi.delta}</span>}
            </div>
          ))}
        </div>
      )}

      {/* 3. Recharts Mini Bar / Progress */}
      {data.visuals &&
        data.visuals.map((vis, vIdx) => {
          if (vis.type === 'bar' && vis.data && vis.x && vis.series && vis.series.length > 0) {
            return (
              <div key={vIdx} className="bg-[#0D2227] p-3 rounded-xl border border-teal-800/40">
                <span className="font-semibold text-gray-200 block mb-2">{vis.title}</span>
                <div className="h-28 w-full min-h-[112px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={vis.data} margin={{ top: 4, right: 8, left: -20, bottom: 0 }}>
                      <XAxis dataKey={vis.x} stroke="#6B7280" tick={{ fill: '#9CA3AF', fontSize: 10 }} />
                      <YAxis stroke="#6B7280" tick={{ fill: '#9CA3AF', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#091E24',
                          borderColor: '#14B8A6',
                          borderRadius: '8px',
                          color: '#fff',
                          fontSize: '11px',
                        }}
                      />
                      <Bar dataKey={vis.series[0].key} fill="#14B8A6" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            );
          }
          if (vis.type === 'table' && vis.columns && vis.rows) {
            return (
              <div key={vIdx} className="bg-[#0D2227] p-3 rounded-xl border border-teal-800/40 overflow-x-auto">
                {vis.caption && <span className="font-semibold text-gray-200 block mb-2">{vis.caption}</span>}
                <table className="w-full text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-teal-800/50 text-teal-300">
                      {vis.columns.map((c, ci) => (
                        <th key={ci} className="py-1 px-1.5 font-semibold">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {vis.rows.map((row, ri) => (
                      <tr key={ri} className="border-b border-teal-900/30 text-gray-300">
                        {row.map((cell, cji) => (
                          <td key={cji} className="py-1 px-1.5">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          }
          return null;
        })}

      {/* 4. Actionable Insights */}
      {data.insights && data.insights.length > 0 && (
        <div className="bg-teal-950/40 border border-teal-800/40 p-2.5 rounded-xl space-y-1">
          {data.insights.map((ins, iIdx) => (
            <p key={iIdx} className="text-teal-200/90 leading-tight">
              • {ins}
            </p>
          ))}
        </div>
      )}

      {/* 5. Emergency Hotline Direct Dial Chips */}
      {data.emergency_hotlines && data.emergency_hotlines.length > 0 && (
        <div className="space-y-1.5 pt-1">
          <span className="text-[11px] font-semibold text-red-300 flex items-center gap-1">
            <PhoneCall className="w-3.5 h-3.5" /> Emergency Contacts:
          </span>
          <div className="flex flex-wrap gap-2">
            {data.emergency_hotlines.map((hotline, hIdx) => (
              <a
                key={hIdx}
                href={`tel:${hotline.number}`}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-950/60 border border-red-700/50 text-red-200 font-bold hover:bg-red-900 transition"
              >
                <span>{hotline.name}:</span>
                <span className="underline">{hotline.number}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* 6. Whitelisted Navigation Links */}
      {data.links && data.links.length > 0 && (
        <div className="flex flex-wrap gap-2 pt-1">
          {data.links.map((link, lIdx) => (
            <Link
              key={lIdx}
              href={link.route}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-900/60 text-teal-200 border border-teal-700/50 hover:bg-teal-800 transition"
            >
              <span>{link.label}</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          ))}
        </div>
      )}

      {/* 7. Suggested Follow-Up Questions */}
      {data.followups && data.followups.length > 0 && (
        <div className="pt-2 border-t border-teal-900/40 space-y-1">
          <span className="text-[10px] text-gray-400 uppercase tracking-wider font-semibold">Suggested Questions:</span>
          {data.followups.map((q, qIdx) => (
            <button
              key={qIdx}
              type="button"
              onClick={() => onFollowupClick(q)}
              className="w-full text-left p-1.5 rounded-lg bg-[#0F2830] hover:bg-teal-900/60 text-teal-300 transition text-[11px] block truncate"
            >
              → {q}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
