import { fireEvent, render, screen } from '@testing-library/react';
import React from 'react';
import { DashboardLayout } from '../custom/DashboardLayout/DashboardLayout';
import {
  DashboardLayoutContext,
  useDashboardLayoutContext
} from '../custom/DashboardLayout/DashboardLayoutContext';
import { WidgetPicker } from '../custom/WidgetPicker/WidgetPicker';
import { SistentThemeProvider } from '../theme';

// ---------------------------------------------------------------------------
// Mock breakpoint / media query
// ---------------------------------------------------------------------------

let mockIsMobile = false;

jest.mock('@mui/material', () => ({
  ...jest.requireActual('@mui/material'),
  useMediaQuery: () => mockIsMobile
}));

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const WIDGETS = <div>Widget Gallery</div>;

function renderLayout(
  props: Partial<React.ComponentProps<typeof DashboardLayout>> & {
    isSidebarOpen: boolean;
  }
) {
  return render(
    <SistentThemeProvider initialMode="light">
      <DashboardLayout sidebarContent={WIDGETS} {...props}>
        <div>Dashboard Content</div>
      </DashboardLayout>
    </SistentThemeProvider>
  );
}

// ---------------------------------------------------------------------------
// Mobile tests
// ---------------------------------------------------------------------------

describe('DashboardLayout – mobile', () => {
  beforeEach(() => {
    mockIsMobile = true;
  });
  afterAll(() => {
    mockIsMobile = false;
  });

  it('renders BottomSheet title and no reopen FAB when isSidebarOpen=true', () => {
    renderLayout({ isSidebarOpen: true });
    // BottomSheet renders its title text
    expect(screen.queryByText('Widget Picker')).not.toBeNull();
    // No reopen FAB while sheet is open
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('does not render BottomSheet or FAB when isSidebarOpen=false', () => {
    renderLayout({ isSidebarOpen: false });
    // BottomSheet title is not rendered
    expect(screen.queryByText('Widget Picker')).toBeNull();
    // No reopen FAB either
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('shows FAB when BottomSheet is closed and keeps edit mode active', () => {
    renderLayout({ isSidebarOpen: true });
    // BottomSheet has its own close button labelled 'Close'
    const closeBtn = screen.getByLabelText('Close');
    fireEvent.click(closeBtn);
    // FAB appears immediately so the user can reopen, while the sheet transitions closed
    expect(screen.queryByLabelText('Open Widget Picker')).not.toBeNull();
  });

  it('reopens BottomSheet when FAB is clicked', () => {
    renderLayout({ isSidebarOpen: true });
    // Close the sheet first
    fireEvent.click(screen.getByLabelText('Close'));
    // FAB is now visible
    expect(screen.queryByLabelText('Open Widget Picker')).not.toBeNull();
    // Click the reopen FAB
    fireEvent.click(screen.getByLabelText('Open Widget Picker'));
    // FAB disappears because sheet is open again
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('hides FAB when showReopenFab=false even when sheet is minimized', () => {
    renderLayout({ isSidebarOpen: true, showReopenFab: false });
    fireEvent.click(screen.getByLabelText('Close'));
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('provides isSheet=true to sidebarContent via context', () => {
    let capturedContext: ReturnType<typeof useDashboardLayoutContext> = null;

    function ContextCapture() {
      capturedContext = useDashboardLayoutContext();
      return null;
    }

    renderLayout({ isSidebarOpen: true, sidebarContent: <ContextCapture /> });

    expect(capturedContext).not.toBeNull();
    expect(capturedContext?.isSheet).toBe(true);
    expect(capturedContext?.isMobile).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Desktop tests
// ---------------------------------------------------------------------------

describe('DashboardLayout – desktop', () => {
  beforeEach(() => {
    mockIsMobile = false;
  });

  it('renders sidebar content and no FAB when isSidebarOpen=true', () => {
    renderLayout({ isSidebarOpen: true });
    expect(screen.queryByText('Widget Gallery')).not.toBeNull();
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('does not render sidebar or FAB when isSidebarOpen=false', () => {
    renderLayout({ isSidebarOpen: false });
    expect(screen.queryByText('Widget Gallery')).toBeNull();
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('provides isSheet=false to sidebarContent via context', () => {
    let capturedContext: ReturnType<typeof useDashboardLayoutContext> = null;

    function ContextCapture() {
      capturedContext = useDashboardLayoutContext();
      return null;
    }

    // Must use WIDGETS to have sidebarContent that renders AND the context capture
    renderLayout({
      isSidebarOpen: true,
      sidebarContent: (
        <>
          <ContextCapture />
          {WIDGETS}
        </>
      )
    });

    expect(capturedContext).not.toBeNull();
    expect(capturedContext?.isSheet).toBe(false);
    expect(capturedContext?.isMobile).toBe(false);
  });

  it('shows FAB and hides sidebar when closeSidebar is called from context', () => {
    let capturedContext: ReturnType<typeof useDashboardLayoutContext> = null;

    function MinimizeButton() {
      capturedContext = useDashboardLayoutContext();
      return (
        <button aria-label="minimize" onClick={() => capturedContext?.closeSidebar()}>
          Minimize
        </button>
      );
    }

    renderLayout({ isSidebarOpen: true, sidebarContent: <MinimizeButton /> });

    // sidebar is open: close button visible, no FAB
    expect(screen.queryByLabelText('minimize')).not.toBeNull();
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();

    // Minimize the sidebar via context
    fireEvent.click(screen.getByLabelText('minimize'));

    // sidebar is hidden: minimize button gone, reopen FAB visible
    expect(screen.queryByLabelText('minimize')).toBeNull();
    expect(screen.queryByLabelText('Open Widget Picker')).not.toBeNull();
  });

  it('reopens desktop sidebar when FAB is clicked after minimizing', () => {
    let capturedContext: ReturnType<typeof useDashboardLayoutContext> = null;

    function MinimizeButton() {
      capturedContext = useDashboardLayoutContext();
      return (
        <button aria-label="minimize" onClick={() => capturedContext?.closeSidebar()}>
          Minimize
        </button>
      );
    }

    renderLayout({ isSidebarOpen: true, sidebarContent: <MinimizeButton /> });

    // Minimize sidebar
    fireEvent.click(screen.getByLabelText('minimize'));
    expect(screen.queryByLabelText('Open Widget Picker')).not.toBeNull();

    // Click reopen FAB
    fireEvent.click(screen.getByLabelText('Open Widget Picker'));
    // Sidebar is back: minimize button visible, no FAB
    expect(screen.queryByLabelText('minimize')).not.toBeNull();
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('respects controlled sidebarVisible=true prop', () => {
    const onSidebarVisibilityChange = jest.fn();
    render(
      <SistentThemeProvider initialMode="light">
        <DashboardLayout
          isSidebarOpen={true}
          sidebarContent={WIDGETS}
          sidebarVisible={true}
          onSidebarVisibilityChange={onSidebarVisibilityChange}
        >
          <div>Dashboard</div>
        </DashboardLayout>
      </SistentThemeProvider>
    );

    expect(screen.queryByText('Widget Gallery')).not.toBeNull();
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('respects controlled sidebarVisible=false prop (shows FAB)', () => {
    const onSidebarVisibilityChange = jest.fn();
    render(
      <SistentThemeProvider initialMode="light">
        <DashboardLayout
          isSidebarOpen={true}
          sidebarContent={WIDGETS}
          sidebarVisible={false}
          onSidebarVisibilityChange={onSidebarVisibilityChange}
        >
          <div>Dashboard</div>
        </DashboardLayout>
      </SistentThemeProvider>
    );

    expect(screen.queryByText('Widget Gallery')).toBeNull();
    expect(screen.queryByLabelText('Open Widget Picker')).not.toBeNull();
  });

  it('calls onSidebarVisibilityChange when FAB is clicked in controlled mode', () => {
    const onSidebarVisibilityChange = jest.fn();
    render(
      <SistentThemeProvider initialMode="light">
        <DashboardLayout
          isSidebarOpen={true}
          sidebarContent={WIDGETS}
          sidebarVisible={false}
          onSidebarVisibilityChange={onSidebarVisibilityChange}
        >
          <div>Dashboard</div>
        </DashboardLayout>
      </SistentThemeProvider>
    );

    fireEvent.click(screen.getByLabelText('Open Widget Picker'));
    expect(onSidebarVisibilityChange).toHaveBeenCalledWith(true);
  });

  it('does not emit onSidebarVisibilityChange on initial mount when isSidebarOpen is false', () => {
    const onSidebarVisibilityChange = jest.fn();
    render(
      <SistentThemeProvider initialMode="light">
        <DashboardLayout
          isSidebarOpen={false}
          sidebarContent={WIDGETS}
          onSidebarVisibilityChange={onSidebarVisibilityChange}
        >
          <div>Dashboard</div>
        </DashboardLayout>
      </SistentThemeProvider>
    );

    expect(onSidebarVisibilityChange).not.toHaveBeenCalled();
  });

  it('stays silent across repeated renders with isSidebarOpen=false and new callback references', () => {
    const calls: jest.Mock[] = [];
    const renderWith = (isSidebarOpen: boolean) => {
      const callback = jest.fn();
      calls.push(callback);
      return (
        <SistentThemeProvider initialMode="light">
          <DashboardLayout
            isSidebarOpen={isSidebarOpen}
            sidebarContent={WIDGETS}
            onSidebarVisibilityChange={callback}
          >
            <div>Dashboard</div>
          </DashboardLayout>
        </SistentThemeProvider>
      );
    };

    const { rerender } = render(renderWith(false));
    rerender(renderWith(false));
    rerender(renderWith(false));
    calls.forEach((callback) => expect(callback).not.toHaveBeenCalled());

    // Turning edit mode on is still reported, once, to the latest callback.
    rerender(renderWith(true));
    expect(calls[calls.length - 1]).toHaveBeenCalledTimes(1);
    expect(calls[calls.length - 1]).toHaveBeenCalledWith(true);
  });

  it('labels the reopen FAB after sidebarTitle', () => {
    renderLayout({ isSidebarOpen: true, sidebarVisible: false, sidebarTitle: 'Chart Library' });
    expect(screen.queryByLabelText('Open Chart Library')).not.toBeNull();
    expect(screen.queryByLabelText('Open Widget Picker')).toBeNull();
  });

  it('merges fabSx over the default FAB position', () => {
    renderLayout({ isSidebarOpen: true, sidebarVisible: false, fabSx: { bottom: 96 } });
    const styles = window.getComputedStyle(screen.getByLabelText('Open Widget Picker'));
    expect(styles.bottom).toBe('96px');
    expect(styles.right).toBe('24px');
  });

  it('keeps the context value stable across re-renders with unchanged props', () => {
    const seen: Array<ReturnType<typeof useDashboardLayoutContext>> = [];
    function Probe() {
      seen.push(useDashboardLayoutContext());
      return null;
    }
    // A fresh element tree each time so React actually re-renders the layout.
    const tree = () => (
      <SistentThemeProvider initialMode="light">
        <DashboardLayout isSidebarOpen sidebarContent={<Probe />}>
          <div>Dashboard</div>
        </DashboardLayout>
      </SistentThemeProvider>
    );
    const { rerender } = render(tree());
    rerender(tree());
    expect(seen.length).toBeGreaterThan(1);
    expect(seen[seen.length - 1]).toBe(seen[0]);
  });
});

// ---------------------------------------------------------------------------
// Context value tests
// ---------------------------------------------------------------------------

describe('DashboardLayoutContext – standalone usage', () => {
  it('useDashboardLayoutContext returns null when used outside DashboardLayout', () => {
    let ctxValue: ReturnType<typeof useDashboardLayoutContext> = undefined as unknown as null;

    function Probe() {
      ctxValue = useDashboardLayoutContext();
      return null;
    }

    render(<Probe />);
    expect(ctxValue).toBeNull();
  });

  it('DashboardLayoutContext.Provider propagates value correctly', () => {
    let ctxValue: ReturnType<typeof useDashboardLayoutContext> = null;
    const mockClose = jest.fn();
    const mockOpen = jest.fn();

    function Probe() {
      ctxValue = useDashboardLayoutContext();
      return null;
    }

    render(
      <DashboardLayoutContext.Provider
        value={{
          isMobile: false,
          isSheet: false,
          isSidebarVisible: true,
          closeSidebar: mockClose,
          openSidebar: mockOpen
        }}
      >
        <Probe />
      </DashboardLayoutContext.Provider>
    );

    expect(ctxValue?.isMobile).toBe(false);
    expect(ctxValue?.isSheet).toBe(false);
    expect(ctxValue?.isSidebarVisible).toBe(true);

    ctxValue?.closeSidebar();
    expect(mockClose).toHaveBeenCalledTimes(1);

    ctxValue?.openSidebar();
    expect(mockOpen).toHaveBeenCalledTimes(1);
  });

  describe('sidebar height derivation from sidebarTopOffset (#1843)', () => {
    it('derives height as calc(100dvh - offset) when sidebarTopOffset is provided without sidebarHeight', () => {
      renderLayout({
        isSidebarOpen: true,
        sidebarTopOffset: '64px',
        sidebarContent: <div data-testid="sidebar-child">content</div>
      });

      const container = screen.getByTestId('sidebar-child').parentElement;
      const styles = window.getComputedStyle(container as Element);
      expect(styles.height).toBe('calc(100dvh - 64px)');
      expect(styles.maxHeight).toBe('calc(100dvh - 64px)');
      expect(styles.top).toBe('64px');
    });

    it('formats numeric sidebarTopOffset in pixels for height calc', () => {
      renderLayout({
        isSidebarOpen: true,
        sidebarTopOffset: 80,
        sidebarContent: <div data-testid="sidebar-child">content</div>
      });

      const container = screen.getByTestId('sidebar-child').parentElement;
      const styles = window.getComputedStyle(container as Element);
      expect(styles.height).toBe('calc(100dvh - 80px)');
      expect(styles.maxHeight).toBe('calc(100dvh - 80px)');
      expect(styles.top).toBe('80px');
    });

    it('respects explicit sidebarHeight when both are provided', () => {
      renderLayout({
        isSidebarOpen: true,
        sidebarTopOffset: '64px',
        sidebarHeight: '500px',
        sidebarContent: <div data-testid="sidebar-child">content</div>
      });

      const container = screen.getByTestId('sidebar-child').parentElement;
      const styles = window.getComputedStyle(container as Element);
      expect(styles.height).toBe('500px');
      expect(styles.maxHeight).toBe('500px');
      expect(styles.top).toBe('64px');
    });

    it('defaults to 100dvh when sidebarTopOffset is 0 or not provided', () => {
      renderLayout({
        isSidebarOpen: true,
        sidebarTopOffset: '0',
        sidebarContent: <div data-testid="sidebar-child">content</div>
      });

      const container = screen.getByTestId('sidebar-child').parentElement;
      const styles = window.getComputedStyle(container as Element);
      expect(styles.height).toBe('100dvh');
      expect(styles.maxHeight).toBe('100dvh');
    });

    it.each(['0px', '0rem', ''])('treats sidebarTopOffset %p as no offset', (sidebarTopOffset) => {
      renderLayout({
        isSidebarOpen: true,
        sidebarTopOffset,
        sidebarContent: <div data-testid="sidebar-child">content</div>
      });

      const container = screen.getByTestId('sidebar-child').parentElement;
      expect(window.getComputedStyle(container as Element).height).toBe('100dvh');
    });

    it('uses a CSS variable offset in the height calc', () => {
      renderLayout({
        isSidebarOpen: true,
        sidebarTopOffset: 'var(--navbar-height)',
        sidebarContent: <div data-testid="sidebar-child">content</div>
      });

      const container = screen.getByTestId('sidebar-child').parentElement;
      expect(window.getComputedStyle(container as Element).height).toBe(
        'calc(100dvh - var(--navbar-height))'
      );
    });
  });
});

// ---------------------------------------------------------------------------
// Close control and focus hand-off (review follow-ups on #1945)
// ---------------------------------------------------------------------------

describe('DashboardLayout – close control and focus hand-off', () => {
  const picker = (
    <WidgetPicker widgetsToAdd={[{ key: 'chart', title: 'Chart' }]} onAddWidget={() => {}} />
  );

  afterEach(() => {
    mockIsMobile = false;
  });

  it('keeps the picker close button in a mobile sheet without a title', () => {
    mockIsMobile = true;
    renderLayout({ isSidebarOpen: true, sidebarTitle: '', sidebarContent: picker });
    expect(screen.queryByLabelText('Close widget picker')).not.toBeNull();
  });

  it('hides the picker close button in a titled mobile sheet', () => {
    mockIsMobile = true;
    renderLayout({ isSidebarOpen: true, sidebarContent: picker });
    expect(screen.queryByLabelText('Close widget picker')).toBeNull();
  });

  it('moves focus to the FAB on close and back into the sidebar on reopen', () => {
    renderLayout({ isSidebarOpen: true, sidebarContent: picker });

    const close = screen.getByLabelText('Close widget picker');
    close.focus();
    fireEvent.click(close);

    const fab = screen.getByLabelText('Open Widget Picker');
    expect(document.activeElement).toBe(fab);

    fireEvent.click(fab);
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Widget Picker' }));
  });

  it('does not take focus from an element the user is still on', () => {
    const tree = (visible: boolean) => (
      <SistentThemeProvider initialMode="light">
        <button>Elsewhere</button>
        <DashboardLayout isSidebarOpen sidebarVisible={visible} sidebarContent={picker}>
          <div>Dashboard</div>
        </DashboardLayout>
      </SistentThemeProvider>
    );
    const { rerender } = render(tree(true));
    const elsewhere = screen.getByText('Elsewhere');
    elsewhere.focus();

    rerender(tree(false));
    expect(document.activeElement).toBe(elsewhere);
  });
});
