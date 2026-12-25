import { act, render, screen, waitFor } from '@testing-library/react';
import type { ChartOptions } from 'billboard.js';
import * as billboard from 'billboard.js';
import { canvas } from 'billboard.js/canvas';
import { execFileSync } from 'child_process';
import { ErrorBoundary as ResettingBoundary } from 'react-error-boundary';
import { BBChart } from '../custom/BBChart';
import { ErrorBoundary } from '../custom/ErrorBoundary';
import { SistentThemeProvider } from '../theme';

// Shaped like billboard.js's ES modules: `bb` plus one function per feature.
// Jest resolves `billboard.js/canvas` to the same prebuilt file, so this mock
// serves both; `canvas` is not enumerable, as the main entry does not export it.
jest.mock('billboard.js', () =>
  Object.defineProperty(
    { __esModule: true, bb: { generate: jest.fn() }, gauge: jest.fn(), zoom: jest.fn() },
    'canvas',
    { value: jest.fn() }
  )
);

const generate = billboard.bb.generate as jest.Mock;
const options: ChartOptions = { data: { columns: [['CPU', 40]], type: 'gauge' } };

describe('BBChart', () => {
  const destroy = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    generate.mockReset().mockReturnValue({ destroy });
  });

  it('registers every billboard.js feature before generating the chart', async () => {
    const { container } = render(<BBChart options={options} />);
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));

    expect(generate).toHaveBeenCalledWith({ bindto: container.firstChild, ...options });
    for (const feature of [billboard.gauge, billboard.zoom] as unknown as jest.Mock[]) {
      expect(feature.mock.invocationCallOrder[0]).toBeLessThan(
        generate.mock.invocationCallOrder[0]
      );
    }
  });

  it('registers canvas rendering only for a chart that asks for it', async () => {
    const { rerender } = render(<BBChart options={options} />);
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));
    expect(canvas).not.toHaveBeenCalled();

    rerender(<BBChart options={{ ...options, render: { mode: 'canvas' } }} />);
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(2));
    expect((canvas as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(
      generate.mock.invocationCallOrder[1]
    );
  });

  it('replaces the chart when the options change and destroys it on unmount', async () => {
    const { rerender, unmount } = render(<BBChart options={options} />);
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(1));

    rerender(<BBChart options={{ ...options }} />);
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(2));
    expect(destroy).toHaveBeenCalledTimes(1);

    unmount();
    expect(destroy).toHaveBeenCalledTimes(2);
  });

  it('generates nothing when unmounted before billboard.js has loaded', async () => {
    const { unmount } = render(<BBChart options={options} />);
    unmount();
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(generate).not.toHaveBeenCalled();
  });

  it('destroys a chart whose own callback unmounts it while it is generated', async () => {
    const { unmount } = render(<BBChart options={options} />);
    generate.mockImplementation(() => {
      unmount();
      return { destroy };
    });
    await waitFor(() => expect(destroy).toHaveBeenCalledTimes(1));
  });

  it('passes a chart error to the nearest error boundary', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    generate.mockImplementation(() => {
      throw new Error('bad options');
    });
    render(
      <SistentThemeProvider>
        <ErrorBoundary>
          <BBChart options={options} />
        </ErrorBoundary>
      </SistentThemeProvider>
    );
    expect(await screen.findByText(/bad options/)).toBeTruthy();
    log.mockRestore();
  });

  it('recovers from a failed chart once the boundary resets with valid options', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    generate.mockImplementationOnce(() => {
      throw new Error('bad options');
    });
    const App = ({ chart }: { chart: ChartOptions }) => (
      <ResettingBoundary resetKeys={[chart]} fallback={<p>failed</p>}>
        <BBChart options={chart} />
      </ResettingBoundary>
    );
    const { rerender } = render(<App chart={options} />);
    await screen.findByText('failed');

    rerender(<App chart={{ ...options }} />);
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(2));
    expect(screen.queryByText('failed')).toBeNull();
    log.mockRestore();
  });

  it('does not hold a failure against options that arrive along with it', async () => {
    generate.mockImplementationOnce(() => {
      throw new Error('bad options');
    });
    const { rerender } = render(<BBChart options={options} />);
    // One act() batches the failure and the new options into the same render.
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(generate).toHaveBeenCalledTimes(1);
      rerender(<BBChart options={{ ...options }} />);
    });
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(2));

    // The options that failed can be used again after another chart has worked.
    rerender(<BBChart options={options} />);
    await waitFor(() => expect(generate).toHaveBeenCalledTimes(3));
  });

  // The mock above has two features. This runs the real ES modules, in Node
  // because Jest would load the prebuilt file, twice as if two charts mounted.
  it('can call every function billboard.js exports, without arguments, on each mount', () => {
    const program = `
      const { bb, default: _, ...features } = await import('billboard.js');
      const register = () => Object.entries(features).map(([name, feature]) => [name, typeof feature()]);
      register();
      process.stdout.write(JSON.stringify(register()));`;
    const registered = JSON.parse(
      execFileSync(process.execPath, ['--input-type=module', '-e', program], { encoding: 'utf8' })
    );
    expect(Object.fromEntries(registered)).toMatchObject({
      gauge: 'string',
      donut: 'string',
      line: 'string',
      zoom: expect.any(String)
    });
  });
});
