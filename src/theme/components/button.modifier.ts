import { Components, Theme } from '@mui/material';

type SemanticColor = 'error' | 'success' | 'warning' | 'info';

const SEMANTIC_COLORS: readonly SemanticColor[] = ['error', 'success', 'warning', 'info'];

export const MuiButton: Components<Theme>['MuiButton'] = {
  styleOverrides: {
    // Variant and colour styles are keyed on the button's props through `variants`,
    // never on compound class selectors such as `&.MuiButton-contained`. Two reasons:
    //
    // 1. Specificity. A compound selector scores (0,2,0) against the (0,1,0) of the
    //    single class that a consumer's `sx` and `styled()` declarations land in, so
    //    every consumer override of a variant colour (and Sistent's own
    //    ModalButtonDanger red) silently lost to the theme. `variants` emit flat
    //    declarations in the same class, ahead of `sx` and `styled()`, which then
    //    win by source order.
    // 2. MUI 7 removed the composite classes (`MuiButton-containedError` and the
    //    like), so a selector naming one matches nothing on MUI 9: it only ever
    //    emits `MuiButton-contained` plus `MuiButton-colorError`.
    //
    // `&.Mui-disabled` stays a compound selector on purpose: the disabled look
    // should outrank a consumer's resting colour, and a consumer restyles it with
    // the same `&.Mui-disabled` key, which then wins by source order.
    root: ({ theme }) => {
      const {
        palette: {
          background: { brand, hover },
          text: { disabled, constant, neutral: TextNeutral },
          border: { neutral }
        },
        typography: { textB2SemiBold }
      } = theme;

      // Contained buttons default to the brand colour, but honour the semantic
      // `color` prop so `<Button variant="contained" color="error">` is not painted
      // brand (keppel). The label colour is derived from each fill, resting and
      // hovered alike, with getContrastText (WCAG): the light warning yellow takes a
      // dark label, and its dark amber hover would leave that dark label at about
      // 3.4:1, so the hover picks its own.
      const labelOn = (fill: string | undefined) =>
        fill ? theme.palette.getContrastText(fill) : constant?.white;
      const semanticContained = SEMANTIC_COLORS.map((color) => {
        const fill = theme.palette.background[color];
        return {
          props: { variant: 'contained' as const, color },
          style: {
            color: labelOn(fill?.default),
            backgroundColor: fill?.default,
            '&:hover': {
              backgroundColor: fill?.hover,
              color: labelOn(fill?.hover)
            }
          }
        };
      });

      return {
        ...textB2SemiBold,
        fontWeight: 500,
        lineHeight: 'normal',
        variants: [
          {
            props: { variant: 'contained' },
            style: {
              color: constant?.white,
              backgroundColor: brand?.default,
              '&:hover': {
                backgroundColor: brand?.hover
              }
            }
          },
          // Listed after the brand default so its flat declarations override it.
          ...semanticContained,
          // The disabled look comes last among the contained rules. Its
          // `&.Mui-disabled` ties the semantic `&:hover` at (0,2,0), so it must
          // follow it in source order, or a disabled button whose consumer restored
          // pointer events (for a `not-allowed` cursor) shows the enabled hover fill.
          {
            props: { variant: 'contained' },
            style: {
              '&.Mui-disabled': {
                color: disabled,
                backgroundColor: brand?.disabled
              }
            }
          },
          {
            props: { variant: 'outlined' },
            style: {
              border: `1px solid ${neutral?.default}`,
              '&:hover': {
                backgroundColor: hover,
                color: TextNeutral?.default
              },
              '&.Mui-disabled': {
                border: `1px solid ${disabled}`,
                backgroundColor: brand?.disabled,
                color: disabled
              }
            }
          }
        ]
      };
    }
  }
};
