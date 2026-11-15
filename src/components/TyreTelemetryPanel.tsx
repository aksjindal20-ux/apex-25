import * as d3 from 'd3';
import React, { useEffect, useRef } from 'react';
import { COMPOUND_SPECS } from '../game/physics';
import type { TyreCompound, TyreTelemetryPoint } from '../game/types';

interface TyreTelemetryPanelProps {
  compound: TyreCompound;
  stintTimeSeconds: number;
  telemetry: TyreTelemetryPoint[];
}

export const TyreTelemetryPanel: React.FC<TyreTelemetryPanelProps> = ({
  compound,
  stintTimeSeconds,
  telemetry,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const spec = COMPOUND_SPECS[compound];
    const width = 288;
    const height = 112;
    const margin = { top: 8, right: 8, bottom: 14, left: 26 };
    const innerW = width - margin.left - margin.right;

    // Split into two synchronized telemetry tracks: Temperature (upper) & Degradation (lower)
    const tempTop = 0;
    const tempH = 38;
    const degTop = 52;
    const degH = 38;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const root = svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const points =
      telemetry.length >= 2
        ? telemetry
        : [
            telemetry[0] ?? {
              time: 0,
              flTemp: 76,
              frTemp: 76,
              rlTemp: 76,
              rrTemp: 76,
              flCond: 100,
              frCond: 100,
              rlCond: 100,
              rrCond: 100,
            },
            {
              ...(telemetry[0] ?? {
                flTemp: 76,
                frTemp: 76,
                rlTemp: 76,
                rrTemp: 76,
                flCond: 100,
                frCond: 100,
                rlCond: 100,
                rrCond: 100,
              }),
              time: Math.max(2, (telemetry[0]?.time ?? 0) + 2),
            },
          ];

    const minTime = points[0].time;
    const maxTime = Math.max(minTime + 4, points[points.length - 1].time);
    const xScale = d3.scaleLinear().domain([minTime, maxTime]).range([0, innerW]);

    // 1. Upper Track: Real-Time Tyre Temperatures (°C) + Optimal Thermal Window
    const tempY = d3.scaleLinear().domain([55, 130]).range([tempTop + tempH, tempTop]).clamp(true);

    // Optimal thermal window band
    root
      .append('rect')
      .attr('x', 0)
      .attr('y', tempY(spec.optimalTempMax))
      .attr('width', innerW)
      .attr('height', Math.max(1, tempY(spec.optimalTempMin) - tempY(spec.optimalTempMax)))
      .attr('fill', '#22c55e')
      .attr('fill-opacity', 0.16);

    const tempAxis = d3
      .axisLeft(tempY)
      .tickValues([60, 95, 125])
      .tickSize(-innerW)
      .tickFormat((d) => `${d}°`);

    const tempAxisG = root.append('g').attr('class', 'd3-temp-axis').call(tempAxis);
    tempAxisG.select('.domain').remove();
    tempAxisG.selectAll('line').attr('stroke', 'rgba(255,255,255,0.08)').attr('stroke-dasharray', '2 2');
    tempAxisG.selectAll('text').attr('fill', '#94a3b8').attr('font-size', '7.5px').attr('font-family', 'monospace');

    const cornerLines: Array<{ key: 'flTemp' | 'frTemp' | 'rlTemp' | 'rrTemp'; color: string }> = [
      { key: 'flTemp', color: '#38bdf8' },
      { key: 'frTemp', color: '#fbbf24' },
      { key: 'rlTemp', color: '#f43f5e' },
      { key: 'rrTemp', color: '#a855f7' },
    ];

    for (const c of cornerLines) {
      const lineGen = d3
        .line<TyreTelemetryPoint>()
        .x((d) => xScale(d.time))
        .y((d) => tempY(d[c.key]))
        .curve(d3.curveMonotoneX);

      root
        .append('path')
        .datum(points)
        .attr('fill', 'none')
        .attr('stroke', c.color)
        .attr('stroke-width', 1.45)
        .attr('d', lineGen);
    }

    // 2. Lower Track: Real-Time Tyre Condition / Degradation (%) + Cliff Reference
    const degY = d3.scaleLinear().domain([0, 100]).range([degTop + degH, degTop]).clamp(true);

    const degAxis = d3
      .axisLeft(degY)
      .tickValues([0, 50, 100])
      .tickSize(-innerW)
      .tickFormat((d) => `${d}%`);

    const degAxisG = root.append('g').attr('class', 'd3-deg-axis').call(degAxis);
    degAxisG.select('.domain').remove();
    degAxisG.selectAll('line').attr('stroke', 'rgba(255,255,255,0.08)').attr('stroke-dasharray', '2 2');
    degAxisG.selectAll('text').attr('fill', '#94a3b8').attr('font-size', '7.5px').attr('font-family', 'monospace');

    // Cliff threshold dashed line
    root
      .append('line')
      .attr('x1', 0)
      .attr('x2', innerW)
      .attr('y1', degY(spec.cliffThreshold))
      .attr('y2', degY(spec.cliffThreshold))
      .attr('stroke', '#ef4444')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '3 2')
      .attr('opacity', 0.75);

    const avgCondArea = d3
      .area<TyreTelemetryPoint>()
      .x((d) => xScale(d.time))
      .y0(degY(0))
      .y1((d) => degY((d.flCond + d.frCond + d.rlCond + d.rrCond) * 0.25))
      .curve(d3.curveMonotoneX);

    root
      .append('path')
      .datum(points)
      .attr('fill', spec.colorHex)
      .attr('fill-opacity', 0.16)
      .attr('d', avgCondArea);

    const condLines: Array<{ key: 'flCond' | 'frCond' | 'rlCond' | 'rrCond'; color: string }> = [
      { key: 'flCond', color: '#38bdf8' },
      { key: 'frCond', color: '#fbbf24' },
      { key: 'rlCond', color: '#f43f5e' },
      { key: 'rrCond', color: '#a855f7' },
    ];

    for (const c of condLines) {
      const lineGen = d3
        .line<TyreTelemetryPoint>()
        .x((d) => xScale(d.time))
        .y((d) => degY(d[c.key]))
        .curve(d3.curveMonotoneX);

      root
        .append('path')
        .datum(points)
        .attr('fill', 'none')
        .attr('stroke', c.color)
        .attr('stroke-width', 1.35)
        .attr('d', lineGen);
    }

    // Bottom Time Axis Label
    const spanSec = maxTime - minTime;
    const timeAxis = d3
      .axisBottom(xScale)
      .ticks(3)
      .tickSize(2)
      .tickFormat((d) => {
        const val = Number(d);
        return spanSec <= 5 ? `${val.toFixed(1)}s` : `${Math.round(val)}s`;
      });

    const timeAxisG = root
      .append('g')
      .attr('transform', `translate(0,${degTop + degH})`)
      .call(timeAxis);
    timeAxisG.select('.domain').attr('stroke', 'rgba(255,255,255,0.18)');
    timeAxisG.selectAll('line').attr('stroke', 'rgba(255,255,255,0.18)');
    timeAxisG.selectAll('text').attr('fill', '#94a3b8').attr('font-size', '7.5px').attr('font-family', 'monospace');
  }, [compound, telemetry]);

  return (
    <div
      className="mt-2 pt-2 border-t border-white/10"
      data-testid="d3-tyre-telemetry"
    >
      <div className="flex items-center justify-between text-[9px] font-bold tracking-wider text-slate-400 mb-1">
        <span>STINT TELEMETRY · {stintTimeSeconds.toFixed(0)}s</span>
        <div className="flex items-center gap-1.5 font-mono">
          <span className="text-[#38bdf8]">FL</span>
          <span className="text-[#fbbf24]">FR</span>
          <span className="text-[#f43f5e]">RL</span>
          <span className="text-[#a855f7]">RR</span>
        </div>
      </div>
      <svg
        ref={svgRef}
        className="w-[288px] h-[112px] block bg-black/40 border border-white/10 rounded-xs"
        aria-label="D3 Real-Time Tyre Temperature and Degradation Stint Telemetry"
      />
    </div>
  );
};
