import type { Chart, ChartOptions } from 'billboard.js';
import { memo, useEffect, useRef, useState } from 'react';

interface BBChartProps {
  options: ChartOptions;
}

/**
 * Bundlers take Sistent's CommonJS build, where a static import of billboard.js
 * becomes a `require` and resolves to `billboard.pkgd.js`, a prebuilt file with
 * core-js polyfills inside. A dynamic import resolves to its ES modules instead,
 * and only when a chart is rendered.
 *
 * The ES modules register no chart types or interactions by themselves, so a
 * string such as `type: 'gauge'` would not work. Every function exported next to
 * `bb` registers one feature; calling them all matches the prebuilt file. Canvas
 * rendering has its own entry, loaded only for a chart that asks for it.
 */
const loadBillboard = async (options: ChartOptions) => {
  const billboard = await import('billboard.js');
  Object.values(billboard).forEach((register) => {
    if (typeof register === 'function') (register as () => unknown)();
  });
  if (options.render?.mode === 'canvas') {
    const { canvas } = await import('billboard.js/canvas');
    canvas();
  }
  return billboard.bb;
};

const BBChart = ({ options }: BBChartProps) => {
  const _chartRef = useRef<HTMLDivElement | null>(null);
  const [failure, setFailure] = useState<{ options: ChartOptions; error: unknown } | null>(null);

  useEffect(() => {
    let chart: Chart | undefined;
    let cancelled = false;

    loadBillboard(options)
      .then((bb) => {
        if (cancelled || !_chartRef.current) return;
        const generated = bb.generate({
          bindto: _chartRef.current,
          ...options
        });
        // A chart callback can unmount this component while the chart is generated.
        if (cancelled) {
          generated.destroy();
          return;
        }
        chart = generated;
        setFailure(null);
      })
      .catch((error: unknown) => {
        if (!cancelled) setFailure({ options, error });
      });

    return () => {
      cancelled = true;
      chart?.destroy();
    };
  }, [options]);

  // Rethrown while rendering so that an error boundary can catch it. Only for the
  // options that failed, so that new ones get their own attempt.
  if (failure && failure.options === options) throw failure.error;

  return <div ref={_chartRef} onClickCapture={(e) => e.stopPropagation()} />;
};

export default memo(BBChart);
