/* eslint-disable @typescript-eslint/no-explicit-any */
import _ from 'lodash';

interface TableData {
  name: string;
  [key: string]: string | number | undefined;
}

interface TableColumn {
  name: string;
  label: string;
  options: {
    sort: boolean;
  };
}

interface TableStructure {
  key: string;
  columns: TableColumn[];
  rows: TableData[];
}

export const splitCamelCaseString = (str: string): string => {
  const pluralPatternRegex = /(?<=\w)[A-Z]+s$/;
  const pluralMatches = str.match(pluralPatternRegex);

  if (!pluralMatches) {
    return _.startCase(str);
  }
  const reconstructedInput = str.replace(pluralPatternRegex, '');

  return _.startCase(reconstructedInput) + ' ' + pluralMatches[0];
};

export const extractPodVolumnTables = (data: TableData[] | null): TableStructure[] => {
  if (!data) {
    return [];
  }
  const uniqueKeys = _.uniq(
    _.flatMap(data, (item) => Object.keys(item).filter((key) => key !== 'name'))
  );

  return uniqueKeys.map((key) => {
    const rows = data
      .filter((item) => _.has(item, key))
      .map((item) => {
        const baseData: TableData = { name: item.name };
        const nestedData = _.get(item, key);

        if (_.isObject(nestedData)) {
          Object.entries(nestedData).forEach(([nestedKey, value]) => {
            baseData[nestedKey] =
              nestedKey === 'defaultMode'
                ? value?.toString()
                : nestedKey === 'sources' && _.isArray(value)
                  ? value?.length
                  : JSON.stringify(value);
          });
        } else {
          baseData[key] = JSON.stringify(nestedData);
        }

        return baseData;
      });

    const columns: TableColumn[] = rows.length
      ? Object.keys(rows[0]).map((columnKey) => ({
          name: columnKey,
          label: _.startCase(columnKey),
          options: {
            sort: false
          }
        }))
      : [];

    return { key, columns, rows };
  });
};

export function isEmptyAtAllDepths(input: any): boolean {
  if (_.isArray(input)) {
    // If the input is an array, check if all items are empty at all depths
    return input.every(isEmptyAtAllDepths);
  } else if (_.isObject(input)) {
    // If the input is an object, check if all properties are empty at all depths
    return _.every(input, isEmptyAtAllDepths);
  } else {
    // If the input is not an array or object, check if it's empty
    return _.isEmpty(input);
  }
}

export const convertToReadableUnit = (value: number): string => {
  if (!value) return '0';

  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let index = 0;

  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }

  return `${value.toFixed(2)} ${units[index]}`;
};

/**
 * Parses a Kubernetes CPU string (e.g., "100m", "1", "1000000n")
 * and returns the CPU value in cores as a float.
 */
export function parseCpu(cpu: string): number {
  if (!cpu) return 0;

  if (cpu.endsWith('n')) {
    // Nanocores → cores
    return parseInt(cpu.slice(0, -1), 10) / 1_000_000_000;
  }

  if (cpu.endsWith('m')) {
    // Millicores → cores
    return parseInt(cpu.slice(0, -1), 10) / 1000;
  }

  // No suffix = cores
  return parseFloat(cpu);
}

const QUANTITY_MULTIPLIERS: Record<string, number> = {
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
  T: 1e12,
  P: 1e15,
  E: 1e18,
  Ki: 1024,
  Mi: 1024 ** 2,
  Gi: 1024 ** 3,
  Ti: 1024 ** 4,
  Pi: 1024 ** 5,
  Ei: 1024 ** 6
};

// Sub-unit suffixes divide by exact integer powers of 10 to avoid float rounding above capacity.
const QUANTITY_DIVISORS: Record<string, number> = {
  n: 1e9,
  u: 1e6,
  m: 1e3
};

const QUANTITY_PATTERN =
  /^([+-]?(?:\d+(?:\.\d*)?|\.\d+))(?:([eE][+-]?\d+)|(Ki|Mi|Gi|Ti|Pi|Ei|[munKkMGTEP]))?$/;

/**
 * Parses a Kubernetes resource quantity string (binary Ki..Ei, decimal n..E,
 * plain numbers, or scientific notation) into a base numeric value, or null if invalid.
 */
export function parseQuantity(value?: string | number | null): number | null {
  if (typeof value === 'number') {
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const match = QUANTITY_PATTERN.exec(trimmed);
  if (!match) {
    return null;
  }
  const numeric = Number(`${match[1]}${match[2] ?? ''}`);
  const suffix = match[3];
  const result = suffix
    ? suffix in QUANTITY_DIVISORS
      ? numeric / QUANTITY_DIVISORS[suffix]
      : numeric * QUANTITY_MULTIPLIERS[suffix]
    : numeric;
  return Number.isFinite(result) && result >= 0 ? result : null;
}

/**
 * Computes reserved/used percentage from Kubernetes capacity and allocatable quantities.
 * Returns null if either value is missing, invalid, non-positive, or produces a negative ratio.
 */
export function computeUsagePercentage(
  capacity?: string | number | null,
  allocatable?: string | number | null
): number | null {
  const total = parseQuantity(capacity);
  const available = parseQuantity(allocatable);
  if (total === null || available === null || total <= 0) {
    return null;
  }
  const used = total - available;
  if (!Number.isFinite(used) || used < 0) {
    return null;
  }
  return (used / total) * 100;
}
