import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { LineChart, BarChart, PieChart } from 'echarts/charts';
import { GridComponent, TooltipComponent, LegendComponent, GraphicComponent, AriaComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';
import type { EChartsOption } from 'echarts';
echarts.use([LineChart, BarChart, PieChart, GridComponent, TooltipComponent, LegendComponent, GraphicComponent, AriaComponent, CanvasRenderer]);
export const palette = ['#2563eb','#7c9cf5','#b8cafa','#16a38a','#f4b860','#94a3b8'];
export const chartBase: EChartsOption = {
  color: palette, textStyle: { fontFamily: 'Inter, system-ui, sans-serif', fontSize: 11, color: '#667085' },
  animationDuration: 400, tooltip: { trigger: 'axis', className: 'chart-tooltip', backgroundColor: '#101828', borderWidth: 0, textStyle: { color: '#fff', fontSize: 12 }, padding: 12 },
  grid: { left: 12, right: 14, top: 24, bottom: 12, containLabel: true }, aria: { enabled: true },
};
export function Chart({ option, label, height = 270 }: { option: EChartsOption; label: string; height?: number }) {
  const element = useRef<HTMLDivElement>(null);
  const chartInstance = useRef<ReturnType<typeof echarts.init> | null>(null);
  useEffect(() => {
    if (!element.current) return;
    const chart = echarts.init(element.current, undefined, { renderer: 'canvas' });
    chartInstance.current = chart;
    const observer = new ResizeObserver(() => chart.resize()); observer.observe(element.current);
    return () => { observer.disconnect(); chart.dispose(); chartInstance.current = null; };
  }, []);
  useEffect(() => {
    const tooltip = { ...chartBase.tooltip, ...(option.tooltip as object ?? {}) };
    chartInstance.current?.setOption({ ...chartBase, ...option, tooltip }, { notMerge: true });
  }, [option]);
  return <div ref={element} style={{ height, width: '100%', minWidth: 0 }} role="img" aria-label={label}/>;
}
