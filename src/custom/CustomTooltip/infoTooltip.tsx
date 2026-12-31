import ButtonBase from '@mui/material/ButtonBase';
import { iconSmall } from '../../constants/iconsSizes';
import InfoOutlinedIcon from '../../icons/InfoOutlined/InfoOutlined';
import CustomTooltip, { CustomTooltipProps } from './customTooltip';

type InfoTooltipProps = {
  helpText: string | React.ReactNode | JSX.Element;
  style?: React.CSSProperties;
  'aria-label'?: string;
} & Omit<CustomTooltipProps, 'title' | 'children' | 'describeChild'>;

const stripMarkdownLinks = (text: string): string => {
  const linkPattern = /\[([^\]]+)\]\(/g;
  let result = '';
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = linkPattern.exec(text)) !== null) {
    let depth = 1;
    let urlEnd = linkPattern.lastIndex;

    while (urlEnd < text.length && depth > 0) {
      if (text[urlEnd] === '\\') {
        urlEnd += 2;
        continue;
      }

      if (text[urlEnd] === '(') depth++;
      if (text[urlEnd] === ')') depth--;
      urlEnd++;
    }

    if (depth > 0) continue;

    result += text.slice(cursor, match.index) + match[1];
    cursor = urlEnd;
    linkPattern.lastIndex = urlEnd;
  }

  return `${result}${text.slice(cursor)}`.trim();
};

const InfoTooltip = ({
  helpText,
  style = {},
  'aria-label': ariaLabel,
  ...props
}: InfoTooltipProps) => {
  const accessibleName =
    ariaLabel ||
    (typeof helpText === 'string' && helpText.trim()
      ? stripMarkdownLinks(helpText) || 'More information'
      : 'More information');

  return (
    <CustomTooltip title={helpText} {...props} describeChild>
      <ButtonBase
        component="span"
        aria-label={accessibleName}
        style={style}
        sx={{
          display: 'flex',
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 0,
          border: 'none',
          borderRadius: '50%',
          background: 'transparent',
          color: 'inherit',
          cursor: 'help',
          '&.Mui-focusVisible': {
            outline: '2px solid currentColor',
            outlineOffset: '2px'
          }
        }}
      >
        <InfoOutlinedIcon {...iconSmall} />
      </ButtonBase>
    </CustomTooltip>
  );
};

export default InfoTooltip;
