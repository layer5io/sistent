import { DEFAULT_FILL_NONE, DEFAULT_HEIGHT, DEFAULT_WIDTH } from '../../constants/constants';
import { IconProps } from '../types';

export type AddCircleVariant = 'outlined' | 'filled';

export type AddCircleIconProps = IconProps & {
  /** Visual variant of the add-circle glyph. Defaults to `'outlined'`. */
  variant?: AddCircleVariant;
};

const OUTLINED_PATH =
  'M26 14h-4v8h-8v4h8v8h4v-8h8v-4h-8v-8zm-2-10c-11.05 0-20 8.95-20 20s8.95 20 20 20 20-8.95 20-20-8.95-20-20-20zm0 36c-8.82 0-16-7.18-16-16s7.18-16 16-16 16 7.18 16 16-7.18 16-16 16z';

const FILLED_PATH =
  'M24 4C12.95 4 4 12.95 4 24s8.95 20 20 20 20-8.95 20-20S35.05 4 24 4zm10 22h-8v8h-4v-8h-8v-4h8v-8h4v8h8v4z';

export const AddCircleIcon = ({
  width = DEFAULT_WIDTH,
  height = DEFAULT_HEIGHT,
  fill = DEFAULT_FILL_NONE,
  variant = 'outlined',
  ...props
}: AddCircleIconProps): JSX.Element => {
  const isFilled = variant === 'filled';

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 48 48"
      xmlns="http://www.w3.org/2000/svg"
      {...props}
    >
      <path
        d={isFilled ? FILLED_PATH : OUTLINED_PATH}
        fill={fill}
        fillRule={isFilled ? 'evenodd' : undefined}
      />
    </svg>
  );
};

export default AddCircleIcon;
