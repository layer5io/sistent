import { styled } from '../../theme';

export const NotificationPopoverContent = styled('div')(({ theme }) => ({
  width: '360px',
  maxHeight: '420px',
  display: 'flex',
  flexDirection: 'column',
  background: theme.palette.background.default,

  '.notification-center-header': {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0.75rem 1rem',
    borderBottom: `1px solid ${theme.palette.border.default}`
  },

  '.notification-center-list': {
    overflowY: 'auto',
    flex: 1
  },

  '.notification-center-empty': {
    padding: '2rem 1rem',
    textAlign: 'center',
    color: theme.palette.text.secondary
  }
}));

export const NotificationListItemRoot = styled('div', {
  shouldForwardProp: (prop) => prop !== 'read'
})<{ read: boolean }>(({ theme, read }) => ({
  display: 'flex',
  alignItems: 'flex-start',
  gap: '0.5rem',
  padding: '0.75rem 1rem',
  borderBottom: `1px solid ${theme.palette.border.default}`,
  background: read ? theme.palette.background.default : theme.palette.background.hover,

  '.notification-center-item-message': {
    margin: 0,
    flex: 1,
    wordBreak: 'break-word'
  },

  '.notification-center-item-time': {
    color: theme.palette.text.secondary,
    fontSize: '0.75rem',
    marginTop: '0.25rem'
  },

  '.notification-center-item-actions': {
    display: 'flex',
    gap: '0.25rem',
    flexShrink: 0
  }
}));
