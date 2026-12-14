import { styled } from '@mui/material';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { Button } from '../base/Button/Button';
import { ModalButtonDanger, ModalButtonPrimary } from '../custom/Modal';
import { createCustomTheme, SistentThemeProvider } from '../theme';
import { cascadedStyle, normalizeColor } from './helpers/cascadedStyle';

// These read the cascade a browser would apply (specificity, then order) from the
// emotion style sheets the render inserts. jsdom's getComputedStyle ignores
// specificity, so it cannot see a theme rule out-ranking a consumer override;
// see helpers/cascadedStyle.ts.

const CONSUMER_PURPLE = '#7b2cbf';

type Mode = 'light' | 'dark';

const renderIn = (mode: Mode, node: React.ReactElement) =>
  render(<SistentThemeProvider initialMode={mode}>{node}</SistentThemeProvider>);

const background = (testId: string, state?: 'hover') =>
  normalizeColor(cascadedStyle(screen.getByTestId(testId), 'backgroundColor', { state }));

const label = (testId: string, state?: 'hover') =>
  normalizeColor(cascadedStyle(screen.getByTestId(testId), 'color', { state }));

describe.each<Mode>(['light', 'dark'])('contained Button colours (%s)', (mode) => {
  const theme = createCustomTheme(mode);

  // Intent: contained buttons honour the semantic `color` prop instead of painting
  // every one brand green (sistent #1674). MUI 7 dropped the composite
  // `MuiButton-containedError` class the theme keyed this on, so on MUI 9 every
  // semantic contained button had rendered brand green again. `success` is left
  // out: its token is the brand keppel itself, so no rendering could tell them apart.
  it.each(['error', 'warning', 'info'] as const)(
    'paints color="%s" with its semantic background, not the brand',
    (color) => {
      renderIn(
        mode,
        <Button variant="contained" color={color} data-testid="semantic">
          Go
        </Button>
      );
      expect(background('semantic')).toBe(normalizeColor(theme.palette.background[color]?.default));
    }
  );

  // Intent: the label stays readable (WCAG) on each fill, resting and hovered.
  // getContrastText owns the choice of ink; this checks the theme asks it about the
  // fill actually shown, including the darker hover fill.
  it('derives the warning label from the resting and the hovered fill', () => {
    renderIn(
      mode,
      <Button variant="contained" color="warning" data-testid="warning">
        Go
      </Button>
    );
    const { warning } = theme.palette.background;
    expect(label('warning')).toBe(
      normalizeColor(theme.palette.getContrastText(warning?.default as string))
    );
    expect(label('warning', 'hover')).toBe(
      normalizeColor(theme.palette.getContrastText(warning?.hover as string))
    );
  });

  // Intent: a consumer's `sx` colour on a contained button takes effect. The
  // theme's compound `&.MuiButton-contained` selector used to out-rank it.
  it('lets a consumer sx background win over the brand default', () => {
    renderIn(
      mode,
      <Button variant="contained" sx={{ backgroundColor: CONSUMER_PURPLE }} data-testid="sx">
        Go
      </Button>
    );
    expect(background('sx')).toBe(normalizeColor(CONSUMER_PURPLE));
  });

  // Bug (review of this fix): the semantic `&:hover` rule tied the disabled rule's
  // specificity and followed it, so a hovered disabled error button showed its
  // enabled hover fill once a consumer restored pointer events, as MUI documents
  // for a `not-allowed` cursor.
  it('keeps the disabled look on a hovered disabled semantic button', () => {
    renderIn(
      mode,
      <Button
        variant="contained"
        color="error"
        disabled
        style={{ pointerEvents: 'auto', cursor: 'not-allowed' }}
        data-testid="disabled"
      >
        Delete
      </Button>
    );
    expect(background('disabled', 'hover')).toBe(
      normalizeColor(theme.palette.background.brand?.disabled)
    );
    expect(label('disabled', 'hover')).toBe(normalizeColor(theme.palette.text.disabled));
  });

  // Same tie on outlined buttons: their `&:hover` and `&.Mui-disabled` both score
  // (0,2,0), so the disabled look holds on hover only while it follows the hover rule.
  it('keeps the disabled look on a hovered disabled outlined button', () => {
    renderIn(
      mode,
      <Button
        variant="outlined"
        disabled
        style={{ pointerEvents: 'auto', cursor: 'not-allowed' }}
        data-testid="outlined"
      >
        Cancel
      </Button>
    );
    expect(background('outlined', 'hover')).toBe(
      normalizeColor(theme.palette.background.brand?.disabled)
    );
    expect(label('outlined', 'hover')).toBe(normalizeColor(theme.palette.text.disabled));
  });
});

describe.each<Mode>(['light', 'dark'])('Modal action buttons (%s)', (mode) => {
  const theme = createCustomTheme(mode);
  const ConsumerDanger = styled(ModalButtonDanger)({ backgroundColor: CONSUMER_PURPLE });
  const ConsumerPrimary = styled(ModalButtonPrimary)({ backgroundColor: CONSUMER_PURPLE });

  // Bug: ModalButtonDanger's red lost to the theme's brand green, so destructive
  // confirmations (DangerConfirmationModal) showed a green Delete button.
  it('renders ModalButtonDanger red, not brand green', () => {
    renderIn(mode, <ModalButtonDanger data-testid="danger">Delete</ModalButtonDanger>);
    expect(background('danger')).toBe(normalizeColor(theme.palette.background.error?.default));
    expect(background('danger', 'hover')).toBe(
      normalizeColor(theme.palette.background.error?.hover)
    );
  });

  // Intent: error is ModalButtonDanger's default colour, not a fixed one, so a
  // consumer's own `color` prop still takes effect.
  it("lets a consumer's color prop replace ModalButtonDanger's error default", () => {
    renderIn(
      mode,
      <ModalButtonDanger color="warning" data-testid="danger">
        Archive
      </ModalButtonDanger>
    );
    expect(background('danger')).toBe(normalizeColor(theme.palette.background.warning?.default));
  });

  // Intent (task goal): a consumer's sx and styled() overrides win on
  // ModalButtonPrimary and ModalButtonDanger.
  it.each([
    [
      'ModalButtonDanger sx',
      <ModalButtonDanger key="d" sx={{ backgroundColor: CONSUMER_PURPLE }} data-testid="override">
        Delete
      </ModalButtonDanger>
    ],
    [
      'styled(ModalButtonDanger)',
      <ConsumerDanger key="ds" data-testid="override">
        Delete
      </ConsumerDanger>
    ],
    [
      'ModalButtonPrimary sx',
      <ModalButtonPrimary key="p" sx={{ backgroundColor: CONSUMER_PURPLE }} data-testid="override">
        Save
      </ModalButtonPrimary>
    ],
    [
      'styled(ModalButtonPrimary)',
      <ConsumerPrimary key="ps" data-testid="override">
        Save
      </ConsumerPrimary>
    ]
  ])('lets a consumer background win on %s', (_name, node) => {
    renderIn(mode, node);
    expect(background('override')).toBe(normalizeColor(CONSUMER_PURPLE));
  });

  // Intent: the disabled look still out-ranks a resting colour, and a consumer who
  // restyles the disabled state with the same `&.Mui-disabled` key wins.
  it('keeps the disabled look over a resting override, and yields to a disabled one', () => {
    renderIn(
      mode,
      <>
        <ModalButtonDanger disabled sx={{ backgroundColor: CONSUMER_PURPLE }} data-testid="rest">
          Delete
        </ModalButtonDanger>
        <ModalButtonPrimary
          disabled
          sx={{ '&.Mui-disabled': { backgroundColor: CONSUMER_PURPLE } }}
          data-testid="disabled"
        >
          Save
        </ModalButtonPrimary>
      </>
    );
    expect(background('rest')).toBe(normalizeColor(theme.palette.background.brand?.disabled));
    expect(background('disabled')).toBe(normalizeColor(CONSUMER_PURPLE));
  });
});
