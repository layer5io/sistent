import { createTheme, getContrastRatio, type PaletteOptions, ThemeProvider } from '@mui/material';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { CatalogCard } from '../custom/CatalogCard';
import CustomCatalogCard, { Pattern } from '../custom/CustomCatalog/CustomCard';
import {
  darkModePalette,
  lightModePalette,
  type PrimitivePalette,
  SistentThemeProvider
} from '../theme';

jest.mock('react-markdown', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>
}));

jest.mock('remark-gfm', () => ({
  __esModule: true,
  default: () => {}
}));

jest.mock('rehype-raw', () => ({
  __esModule: true,
  default: () => {}
}));

jest.mock('../custom/CustomCatalog/Helper', () => ({
  ...jest.requireActual('../custom/CustomCatalog/Helper'),
  handleImage: jest.fn()
}));

const mockPattern: Pattern = {
  id: 'test-pattern-1',
  userId: 'user-1',
  patternFile: 'test-pattern-file',
  user: {
    firstName: 'Test',
    lastName: 'User'
  },
  avatarUrl: 'https://example.com/avatar.png',
  name: 'Istio Service Mesh',
  downloadCount: 1200,
  cloneCount: 450,
  viewCount: 300,
  deploymentCount: 100,
  shareCount: 50,
  updatedAt: '2026-01-01',
  createdAt: '2026-01-01',
  visibility: 'public'
};

const darkBrand = { background: '#ffffff', foreground: '#455a64' };
const lightBrand = { background: '#000000', foreground: '#e7eff3' };
const nearThresholdBrand = { background: '#777777', foreground: '#000000' };
const minimumNormalTextContrast = 4.5;

const paletteCases: Array<{
  name: string;
  mode: 'light' | 'dark';
  customTheme?: Partial<PrimitivePalette>;
  muiTheme?: ReturnType<typeof createTheme>;
  surface: string;
  foreground: string;
}> = [
  {
    name: 'default light',
    mode: 'light',
    surface: lightModePalette.surface.primary,
    foreground: lightModePalette.text!.default!
  },
  {
    name: 'default dark',
    mode: 'dark',
    surface: darkModePalette.surface.primary,
    foreground: darkModePalette.text!.default!
  },
  {
    name: 'branded light',
    mode: 'light',
    customTheme: lightBrand,
    surface: lightBrand.background,
    foreground: lightBrand.foreground
  },
  {
    name: 'branded dark',
    mode: 'dark',
    customTheme: darkBrand,
    surface: darkBrand.background,
    foreground: darkBrand.foreground
  },
  {
    name: 'near-threshold brand in light mode',
    mode: 'light',
    customTheme: nearThresholdBrand,
    surface: nearThresholdBrand.background,
    foreground: nearThresholdBrand.foreground
  },
  {
    name: 'near-threshold brand in dark mode',
    mode: 'dark',
    customTheme: nearThresholdBrand,
    surface: nearThresholdBrand.background,
    foreground: nearThresholdBrand.foreground
  },
  ...(['light', 'dark'] as const).map((mode) => {
    // Intentionally omit Sistent tokens to exercise the standard MUI fallback.
    const muiTheme = createTheme({ palette: { mode } as PaletteOptions });
    return {
      name: `standard MUI ${mode}`,
      mode,
      muiTheme,
      surface: muiTheme.palette.background.default,
      foreground: muiTheme.palette.text.primary
    };
  })
];

describe.each([
  {
    name: 'CustomCatalogCard',
    card: (
      <CustomCatalogCard
        pattern={mockPattern}
        patternType="design"
        isDetailed={true}
        cardTechnologies={false}
      />
    )
  },
  {
    name: 'CatalogCard',
    card: (
      <CatalogCard
        pattern={mockPattern}
        patternType="design"
        cardHeight="300px"
        cardWidth="250px"
        cardStyles={{}}
        type="design"
      />
    )
  }
])('$name', ({ card }) => {
  it.each(paletteCases)(
    'renders readable metrics in $name',
    ({ mode, customTheme, muiTheme, surface, foreground }) => {
      render(
        muiTheme ? (
          <ThemeProvider theme={muiTheme}>{card}</ThemeProvider>
        ) : (
          <SistentThemeProvider initialMode={mode} customTheme={customTheme}>
            {card}
          </SistentThemeProvider>
        )
      );

      const expected = document.createElement('div');
      expected.style.backgroundColor = surface;
      expected.style.color = foreground;

      for (const value of ['1200', '450', '300', '100', '50']) {
        const count = screen.getByText(value);
        const metric = count.parentElement!;
        const footer = metric.parentElement!;
        const iconPath = metric.querySelector('svg > path')!;

        const renderedSurface = window.getComputedStyle(footer).backgroundColor;
        const renderedForeground = window.getComputedStyle(count).color;

        expect(getContrastRatio(renderedForeground, renderedSurface)).toBeGreaterThanOrEqual(
          minimumNormalTextContrast
        );
        expect(renderedSurface).toBe(expected.style.backgroundColor);
        expect(renderedForeground).toBe(expected.style.color);
        expect(window.getComputedStyle(iconPath).color).toBe(expected.style.color);
        expect(window.getComputedStyle(iconPath).fill).toBe('currentColor');
        if (iconPath.hasAttribute('stroke')) {
          expect(window.getComputedStyle(iconPath).stroke).toBe('currentColor');
        }
      }
    }
  );
});
