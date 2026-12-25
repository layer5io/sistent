import type { SxProps, Theme } from '@mui/material';
import React from 'react';
import { Box, IconButton, Stack, Typography } from '../../base';
import { AddIcon, CloseIcon } from '../../icons';
import { useTheme } from '../../theme';
import { useDashboardLayoutContext } from '../DashboardLayout/DashboardLayoutContext';

export interface WidgetItem {
  key: string;
  title: string;
  thumbnail?: string;
  [key: string]: unknown; // Allow passing extra widget properties
}

export type WidgetPickerHeaderPreset = 'default' | 'brand';

export interface WidgetPickerProps {
  /** The list of widgets available to add */
  widgetsToAdd: WidgetItem[];

  /** Callback when a widget is clicked to be added */
  onAddWidget: (widget: Omit<WidgetItem, 'key'>, key: string) => void;

  /**
   * Preferred close handler. When provided, it takes precedence over the
   * layout context's `closeSidebar` handler.
   *
   * Passing `onClose` does not by itself decide whether the close button
   * renders (see `showCloseButton`). Inside a titled DashboardLayout BottomSheet
   * (below the `md` breakpoint) the button is hidden, because the sheet
   * already has its own close control, unless `showCloseButton` is `true`;
   * an untitled sheet has no close control of its own, so the picker keeps
   * its button there.
   */
  onClose?: () => void;

  /**
   * Explicit override for close-button visibility.
   * - `true`  → render the close button when a close handler (`onClose` or
   *   the layout's `closeSidebar`) is available.
   * - `false` → never render it.
   * - `undefined` (default) → auto-detect: hidden when embedded in a
   *   DashboardLayout BottomSheet that shows its own close control (a sheet
   *   with a title); otherwise shown when a close handler is available.
   */
  showCloseButton?: boolean;

  /**
   * Header color preset. The default keeps the neutral background.default / text.primary
   * treatment; 'brand' uses background.brand.default (falling back to primary.main) with
   * text.inverse.
   * @default 'default'
   */
  headerPreset?: WidgetPickerHeaderPreset;

  /** Custom background color for the header. Overrides the selected preset's background. */
  headerBackgroundColor?: string;

  /** Custom text color for the header. Overrides the selected preset's text color. */
  headerTextColor?: string;

  /** Custom styles for the outer container (e.g. for custom box shadows or borders) */
  containerSx?: SxProps<Theme>;
}

export const WidgetPicker: React.FC<WidgetPickerProps> = ({
  widgetsToAdd,
  onAddWidget,
  onClose,
  showCloseButton,
  headerPreset = 'default',
  headerBackgroundColor,
  headerTextColor,
  containerSx = {}
}) => {
  const theme = useTheme();
  const layoutContext = useDashboardLayoutContext();

  // The button only renders when something can handle the click. An explicit
  // `showCloseButton` wins otherwise; by default it is hidden inside a mobile
  // BottomSheet that already shows its own close control.
  const hasCloseHandler = Boolean(onClose ?? layoutContext?.closeSidebar);
  const sheetShowsOwnClose =
    Boolean(layoutContext?.isSheet) && layoutContext?.sheetHasCloseControl !== false;
  const shouldShowClose =
    showCloseButton !== undefined
      ? showCloseButton && hasCloseHandler
      : !sheetShowsOwnClose && hasCloseHandler;

  const handleClose = () => {
    if (onClose) {
      onClose();
    } else {
      layoutContext?.closeSidebar?.();
    }
  };
  const presetBackgroundColor =
    headerPreset === 'brand'
      ? (theme.palette.background.brand?.default ?? theme.palette.primary.main)
      : theme.palette.background.default;
  const presetTextColor =
    headerPreset === 'brand' ? theme.palette.text.inverse : theme.palette.text.primary;
  const resolvedHeaderBackgroundColor = headerBackgroundColor || presetBackgroundColor;
  const resolvedHeaderTextColor = headerTextColor || presetTextColor;

  return (
    <Box
      sx={[
        {
          display: 'flex',
          flexDirection: 'column',
          height: '100%',
          width: '100%',
          backgroundColor: theme.palette.background.paper
        },
        ...(Array.isArray(containerSx) ? containerSx : [containerSx])
      ]}
    >
      <Stack
        direction="row"
        sx={{
          alignItems: 'center',
          justifyContent: 'space-between',
          px: 2,
          py: 1.5,
          borderBottom: `1px solid ${theme.palette.divider}`,
          background: resolvedHeaderBackgroundColor,
          flexShrink: 0,
          zIndex: 1
        }}
      >
        <Typography variant="h5" sx={{ color: resolvedHeaderTextColor }}>
          Widgets
        </Typography>
        {shouldShowClose && (
          <IconButton aria-label="Close widget picker" onClick={handleClose} size="small">
            <CloseIcon fill={resolvedHeaderTextColor} width="20" />
          </IconButton>
        )}
      </Stack>

      <Box
        sx={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.75rem',
          p: 2,
          overflowY: 'auto',
          flex: 1,
          minHeight: 0,
          scrollbarWidth: 'thin',
          scrollbarColor: `${theme.palette.divider} transparent`,
          '&::-webkit-scrollbar': {
            width: '8px',
            height: '8px'
          },
          '&::-webkit-scrollbar-track': {
            background: 'transparent'
          },
          '&::-webkit-scrollbar-thumb': {
            backgroundColor: theme.palette.divider,
            borderRadius: '4px',
            border: '2px solid transparent',
            backgroundClip: 'content-box',
            '&:hover': {
              backgroundColor: theme.palette.text.secondary
            }
          }
        }}
      >
        {widgetsToAdd.length === 0 && (
          <Typography
            variant="body2"
            sx={{ color: theme.palette.text.primary, textAlign: 'center', mt: 2 }}
          >
            All widgets added to the layout.
          </Typography>
        )}

        {widgetsToAdd.map(({ key, ...widget }) => (
          <Box
            key={key}
            sx={{
              width: '100%',
              minWidth: '16rem',
              p: 1.5,
              height: '18rem',
              flexShrink: 0,
              backgroundColor: theme.palette.background.secondary,
              boxShadow: theme.shadows[1],
              borderRadius: 1
            }}
          >
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="button">{widget.title}</Typography>
              <IconButton
                aria-label={`Add ${widget.title} widget`}
                onClick={() => onAddWidget(widget, key)}
              >
                <AddIcon fill={theme.palette.text.primary} width="30" />
              </IconButton>
            </Stack>
            {widget.thumbnail && (
              <img
                src={widget.thumbnail}
                alt={widget.title}
                style={{
                  width: '100%',
                  height: 'auto',
                  maxHeight: '180px',
                  objectFit: 'contain',
                  marginTop: '0.5rem'
                }}
              />
            )}
          </Box>
        ))}
      </Box>
    </Box>
  );
};
