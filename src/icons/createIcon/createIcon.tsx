import React from 'react';
import { DEFAULT_FILL_NONE, DEFAULT_HEIGHT, DEFAULT_WIDTH } from '../../constants/constants';
import { IconProps } from '../types';

/**
 * Configuration options for creating an SVG icon component with `createIcon`.
 */
export interface CreateIconOptions {
  /**
   * The fallback viewBox for this icon. An explicitly supplied viewBox in
   * defaultProps or caller props takes precedence, including undefined.
   * @default '0 0 24 24'
   */
  viewBox?: string;

  /**
   * Custom SVG content, or a callback that receives the merged icon props.
   * A callback or truthy React node takes precedence over d.
   */
  path?: React.ReactNode | ((props: IconProps) => React.ReactNode);

  /**
   * Shorthand SVG path `d` attribute when providing a single path string.
   */
  d?: string;

  /**
   * The display name of the icon component (for React DevTools and testing).
   */
  displayName?: string;

  /**
   * Default props to override standard defaults (e.g. custom default fill or dimensions).
   */
  defaultProps?: Partial<IconProps> & Record<string, unknown>;
}

/**
 * Creates an icon component that forwards its ref to the root SVG. Import
 * `createIcon` and `CreateIconOptions` from `@sistent/sistent`.
 *
 * Caller props override configured defaults. An omitted viewBox or xmlns
 * uses its configured or built-in default. An explicit undefined omits the
 * corresponding SVG attribute. A nonempty title renders an SVG title element.
 *
 * @param options - Configuration options for the icon (viewBox, path, d, displayName, defaultProps).
 * @returns A React forwardRef component rendering the SVG icon.
 */
export function createIcon(
  options: CreateIconOptions
): React.ForwardRefExoticComponent<IconProps & React.RefAttributes<SVGSVGElement>> {
  const {
    viewBox: defaultViewBox = '0 0 24 24',
    d: pathDefinition,
    path: pathElement,
    displayName,
    defaultProps = {}
  } = options;

  /** Renders the configured icon and forwards the ref to its SVG element. */
  const Comp = React.forwardRef<SVGSVGElement, IconProps>((props, ref) => {
    const mergedProps = { viewBox: defaultViewBox, ...defaultProps, ...props };
    const {
      width = DEFAULT_WIDTH,
      height = DEFAULT_HEIGHT,
      fill = DEFAULT_FILL_NONE,
      title,
      viewBox,
      ...rest
    } = mergedProps;

    let content: React.ReactNode = null;
    if (typeof pathElement === 'function') {
      content = pathElement(mergedProps);
    } else if (pathElement) {
      content = pathElement;
    } else if (pathDefinition) {
      content = <path d={pathDefinition} fill={fill} />;
    }

    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        {...rest}
        ref={ref}
        width={width}
        height={height}
        fill={fill}
        viewBox={viewBox}
      >
        {title && <title>{title}</title>}
        {content}
      </svg>
    );
  });

  Comp.displayName = displayName || 'Icon';

  return Comp;
}

export default createIcon;
