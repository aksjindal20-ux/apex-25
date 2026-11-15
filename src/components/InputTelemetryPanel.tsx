import * as d3 from 'd3';
import React, { useEffect, useRef } from 'react';
import type { InputTelemetryPoint } from '../game/types';

interface InputTelemetryPanelProps {
  throttle: number;
  brake: number;
  steerInput: number;
  ersCharge: number;
  ersDeploying: boolean;
  drsOpen: boolean;
  telemetry: InputTelemetryPoint[];
}

export const InputTelemetryPanel: React.FC<InputTelemetryPanelProps> = ({
  throttle,
  brake,
  steerInput,
  ersCharge,
  ersDeploying,
  drsOpen,
  telemetry,
}) => {
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const width = 380;
    const height = 104;
    const margin = { top: 6, right: 8, bottom: 13, left: 26 };
    const innerW = width - margin.left - margin.right;

    // Two stacked synchronized trace tracks:
    // 1. Pedals (Throttle + Brake 0..100%)
    // 2. Steering (-100% R .. +100% L) + ERS/DRS active usage strips
    const pedalTop = 0;
    const pedalH = 33;
    const steerTop = 46;
    const steerH = 28;
    const aeroTop = 79;
    const aeroH = 6;

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();

    const root = svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const fallback: InputTelemetryPoint = {
      time: 0,
      throttle,
      brake,
      steer: steerInput,
      ersDeploying,
      drsOpen,
      ersCharge,
      speedKmh: 0,
    };

    const points =
      telemetry.length >= 2
        ? telemetry
        : [
            telemetry[0] ?? fallback,
            {
              ...(telemetry[0] ?? fallback),
              time: Math.max(0.5, (telemetry[0]?.time ?? 0) + 1.5),
            },
          ];

    const maxT = points[points.length - 1].time;
    const minT = Math.min(points[0].time, Math.max(0, maxT - 7.5));
    const xScale = d3.scaleLinear().domain([minT, Math.max(minT + 1.5, maxT)]).range([0, innerW]);

    // --- Track 1: Throttle (Green) & Brake (Red) 0..100% + Speed Curve (White dashed) ---
    const pedalY = d3.scaleLinear().domain([0, 1]).range([pedalTop + pedalH, pedalTop]).clamp(true);
    const speedY = d3.scaleLinear().domain([0, 360]).range([pedalTop + pedalH, pedalTop]).clamp(true);

    const pedalAxis = d3
      .axisLeft(pedalY)
      .tickValues([0, 0.5, 1])
      .tickSize(-innerW)
      .tickFormat((d) => `${Math.round(Number(d) * 100)}`);
    const pedalAxisG = root.append('g').call(pedalAxis);
    pedalAxisG.select('.domain').remove();
    pedalAxisG.selectAll('line').attr('stroke', 'rgba(255,255,255,0.08)').attr('stroke-dasharray', '2 2');
    pedalAxisG.selectAll('text').attr('fill', '#94a3b8').attr('font-size', '7px').attr('font-family', 'monospace');

    // Speed reference line (subtle silver)
    const speedLine = d3
      .line<InputTelemetryPoint>()
      .x((d) => xScale(d.time))
      .y((d) => speedY(d.speedKmh))
      .curve(d3.curveMonotoneX);
    root
      .append('path')
      .datum(points)
      .attr('fill', 'none')
      .attr('stroke', '#cbd5e1')
      .attr('stroke-width', 1)
      .attr('stroke-dasharray', '2 2')
      .attr('opacity', 0.45)
      .attr('d', speedLine);

    // Throttle fill & trace
    const thrArea = d3
      .area<InputTelemetryPoint>()
      .x((d) => xScale(d.time))
      .y0(pedalY(0))
      .y1((d) => pedalY(d.throttle))
      .curve(d3.curveStepAfter);
    root.append('path').datum(points).attr('fill', '#22c55e').attr('fill-opacity', 0.14).attr('d', thrArea);

    const thrLine = d3
      .line<InputTelemetryPoint>()
      .x((d) => xScale(d.time))
      .y((d) => pedalY(d.throttle))
      .curve(d3.curveStepAfter);
    root.append('path').datum(points).attr('fill', 'none').attr('stroke', '#22c55e').attr('stroke-width', 1.6).attr('d', thrLine);

    // Brake fill & trace
    const brkArea = d3
      .area<InputTelemetryPoint>()
      .x((d) => xScale(d.time))
      .y0(pedalY(0))
      .y1((d) => pedalY(d.brake))
      .curve(d3.curveStepAfter);
    root.append('path').datum(points).attr('fill', '#ef4444').attr('fill-opacity', 0.16).attr('d', brkArea);

    const brkLine = d3
      .line<InputTelemetryPoint>()
      .x((d) => xScale(d.time))
      .y((d) => pedalY(d.brake))
      .curve(d3.curveStepAfter);
    root.append('path').datum(points).attr('fill', 'none').attr('stroke', '#ef4444').attr('stroke-width', 1.6).attr('d', brkLine);

    // --- Track 2: Steering Input (-1 R .. +1 L) ---
    const steerY = d3.scaleLinear().domain([-1, 1]).range([steerTop + steerH, steerTop]).clamp(true);
    const steerAxis = d3
      .axisLeft(steerY)
      .tickValues([-1, 0, 1])
      .tickSize(-innerW)
      .tickFormat((d) => (Number(d) === 1 ? 'L' : Number(d) === -1 ? 'R' : '0'));
    const steerAxisG = root.append('g').call(steerAxis);
    steerAxisG.select('.domain').remove();
    steerAxisG
      .selectAll('line')
      .attr('stroke', (d) => (Number(d) === 0 ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.06)'))
      .attr('stroke-dasharray', '2 2');
    steerAxisG.selectAll('text').attr('fill', '#94a3b8').attr('font-size', '7px').attr('font-family', 'monospace');

    const steerLine = d3
      .line<InputTelemetryPoint>()
      .x((d) => xScale(d.time))
      .y((d) => steerY(d.steer))
      .curve(d3.curveMonotoneX);
    root.append('path').datum(points).attr('fill', 'none').attr('stroke', '#38bdf8').attr('stroke-width', 1.6).attr('d', steerLine);

    // --- Track 3: Synchronized ERS & DRS Active Bands ---
    root
      .append('rect')
      .attr('x', 0)
      .attr('y', aeroTop)
      .attr('width', innerW)
      .attr('height', aeroH)
      .attr('fill', 'rgba(15,23,42,0.75)');

    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i];
      const p1 = points[i + 1];
      const x0 = xScale(p0.time);
      const segW = Math.max(1.5, xScale(p1.time) - x0);
      if (p0.ersDeploying) {
        root
          .append('rect')
          .attr('x', x0)
          .attr('y', aeroTop)
          .attr('width', segW)
          .attr('height', aeroH * 0.5)
          .attr('fill', '#f59e0b');
      }
      if (p0.drsOpen) {
        root
          .append('rect')
          .attr('x', x0)
          .attr('y', aeroTop + aeroH * 0.5)
          .attr('width', segW)
          .attr('height', aeroH * 0.5)
          .attr('fill', '#10b981');
      }
    }

    // Time axis below
    const timeAxis = d3
      .axisBottom(xScale)
      .ticks(4)
      .tickSize(2)
      .tickFormat((d) => {
        const val = Number(d);
        return maxT - minT < 4 ? `${val.toFixed(1)}s` : `${Math.round(val)}s`;
      });
    const timeAxisG = root
      .append('g')
      .attr('transform', `translate(0,${aeroTop + aeroH})`)
      .call(timeAxis);
    timeAxisG.select('.domain').attr('stroke', 'rgba(255,255,255,0.16)');
    timeAxisG.selectAll('line').attr('stroke', 'rgba(255,255,255,0.16)');
    timeAxisG.selectAll('text').attr('fill', '#94a3b8').attr('font-size', '7px').attr('font-family', 'monospace');
  }, [telemetry, throttle, brake, steerInput, ersDeploying, drsOpen, ersCharge]);

  const steerPct = Math.round(Math.abs(steerInput) * 100);
  const steerLabel = steerInput > 0.04 ? `L${steerPct}%` : steerInput < -0.04 ? `R${steerPct}%` : '0%';

  return (
    <div
      data-testid="input-telemetry-overlay"
      className="bg-[#0b0f17]/90 border border-white/15 rounded-sm px-3 py-2 shadow-xl w-[395px] max-w-full"
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[9px] font-black tracking-[0.16em] text-slate-300 uppercase">
          Input Telemetry
        </span>
        <div className="flex items-center gap-2.5 text-[10px] font-mono font-bold tabular-nums">
          <span className="text-emerald-400" data-testid="telemetry-thr">
            THR {Math.round(throttle * 100)}%
          </span>
          <span className="text-red-400" data-testid="telemetry-brk">
            BRK {Math.round(brake * 100)}%
          </span>
          <span className="text-sky-400" data-testid="telemetry-str">
            STR {steerLabel}
          </span>
          <span className={ersDeploying ? 'text-amber-400' : 'text-slate-500'}>
            ERS {ersCharge}%
          </span>
          <span className={drsOpen ? 'text-emerald-300' : 'text-slate-500'}>
            DRS {drsOpen ? 'ON' : 'OFF'}
          </span>
        </div>
      </div>

      <svg
        ref={svgRef}
        className="w-full h-[104px] block bg-black/45 border border-white/10 rounded-xs"
        aria-label="Live Throttle Brake Steering ERS and DRS Input Telemetry Graphs"
      />
    </div>
  );
};
