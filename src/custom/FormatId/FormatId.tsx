import { Box, IconButton, Tooltip, Typography } from '@mui/material';
import _ from 'lodash';
import React, { useEffect, useRef, useState } from 'react';
import { CopyIcon } from '../../icons';
import { useTheme } from '../../theme';

interface FormatIdProps {
  id: string;
}

export const FormatId: React.FC<FormatIdProps> = ({ id }) => {
  const [copied, setCopied] = useState(false);
  const isMountedRef = useRef(true);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const theme = useTheme();

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  // Truncates the id to 15 characters and adds an ellipsis and adds a clipboard copy button
  const copyToClipboard = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!navigator.clipboard?.writeText) {
      return;
    }

    Promise.resolve(navigator.clipboard.writeText(id))
      .then(() => {
        if (!isMountedRef.current) {
          return;
        }
        setCopied(true);
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
        // Reset the copied status after a brief delay
        timeoutRef.current = setTimeout(() => {
          setCopied(false);
          timeoutRef.current = null;
        }, 2000);
      })
      .catch(() => {
        if (isMountedRef.current) {
          setCopied(false);
        }
      });
  };

  const truncatedId = _.truncate(id, { length: 15 });

  return (
    <Box sx={{ display: 'flex', alignItems: 'center' }}>
      <Tooltip title={id} placement="top">
        <Typography
          variant="body2"
          style={{
            cursor: 'pointer',
            textWrap: 'nowrap',
            color: theme.palette.text.primary
          }}
        >
          {truncatedId}
        </Typography>
      </Tooltip>
      <Tooltip title={copied ? 'Copied!' : 'Copy'} placement="top">
        <IconButton
          type="button"
          size="small"
          aria-label={copied ? 'Copied ID' : 'Copy ID'}
          onClick={copyToClipboard}
          sx={{ padding: '0.25rem' }}
        >
          <CopyIcon width={16} height={16} fill={theme.palette.action.active} />
        </IconButton>
      </Tooltip>
    </Box>
  );
};
