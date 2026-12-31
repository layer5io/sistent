import ButtonBase from '@mui/material/ButtonBase';
import { iconSmall } from '../../constants/iconsSizes';
import InfoOutlinedIcon from '../../icons/InfoOutlined/InfoOutlined';
import CustomTooltip, { CustomTooltipProps } from './customTooltip';

type InfoTooltipProps = {
  helpText: string | React.ReactNode | JSX.Element;
  style?: React.CSSProperties;
  'aria-label'?: string;
} & Omit<CustomTooltipProps, 'title' | 'children'>;

const stripMarkdownLinks = (text: string): string =>
  text.replace(/\[([^\]]+)\]\(([^)]*)\)/g, '$1').trim();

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
    <CustomTooltip title={helpText} describeChild {...props}>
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
