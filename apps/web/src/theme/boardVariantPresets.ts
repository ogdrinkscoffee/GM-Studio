export type HairlineVariantId = 'standard' | 'inverted';
export type ElectricVariantId = 'standard' | 'inverted';
export type CarvedWoodId = 'walnut' | 'oak' | 'ebony';

export interface BoardVariantPreset<TId extends string = string> {
  id: TId;
  label: string;
  lightSquareHex: string;
  darkSquareHex: string;
  accentHex: string;
}

export const HAIRLINE_VARIANT_STORAGE_KEY = 'gm_hairline_board_variant';
export const ELECTRIC_VARIANT_STORAGE_KEY = 'gm_electric_board_variant';
export const CARVED_WOOD_STORAGE_KEY = 'gm_carved_wood_preset';

export const HAIRLINE_VARIANTS: readonly BoardVariantPreset<HairlineVariantId>[] = [
  {
    id: 'standard',
    label: 'Standard',
    lightSquareHex: '#fafaf8',
    darkSquareHex: '#cdd1d7',
    accentHex: '#0f172a'
  },
  {
    id: 'inverted',
    label: 'Inverted',
    lightSquareHex: '#495260',
    darkSquareHex: '#171c24',
    accentHex: '#f8fafc'
  }
];

export const ELECTRIC_VARIANTS: readonly BoardVariantPreset<ElectricVariantId>[] = [
  {
    id: 'standard',
    label: 'Blue & Yellow',
    lightSquareHex: '#e4f2ff',
    darkSquareHex: '#1e3f78',
    accentHex: '#facc15'
  },
  {
    id: 'inverted',
    label: 'Yellow & Blue',
    lightSquareHex: '#fefce8',
    darkSquareHex: '#facc15',
    accentHex: '#38bdf8'
  }
];

export const CARVED_WOOD_PRESETS: readonly BoardVariantPreset<CarvedWoodId>[] = [
  {
    id: 'walnut',
    label: 'Walnut',
    lightSquareHex: '#f2e1c4',
    darkSquareHex: '#9a6442',
    accentHex: '#e6c280'
  },
  {
    id: 'oak',
    label: 'Oak',
    lightSquareHex: '#f7edd9',
    darkSquareHex: '#b98448',
    accentHex: '#f3d78a'
  },
  {
    id: 'ebony',
    label: 'Ebony',
    lightSquareHex: '#ebe6dc',
    darkSquareHex: '#3b322d',
    accentHex: '#e5c896'
  }
];

const DEFAULT_HAIRLINE: HairlineVariantId = 'standard';
const DEFAULT_ELECTRIC: ElectricVariantId = 'standard';
const DEFAULT_CARVED: CarvedWoodId = 'walnut';

export function normalizeHairlineVariantId(raw: unknown): HairlineVariantId {
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'inverted') {
    return 'inverted';
  }
  return DEFAULT_HAIRLINE;
}

export function normalizeElectricVariantId(raw: unknown): ElectricVariantId {
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'inverted') {
    return 'inverted';
  }
  return DEFAULT_ELECTRIC;
}

export function normalizeCarvedWoodId(raw: unknown): CarvedWoodId {
  if (typeof raw === 'string') {
    const cleaned = raw.trim().toLowerCase();
    if (cleaned === 'oak' || cleaned === 'ebony' || cleaned === 'walnut') {
      return cleaned;
    }
  }
  return DEFAULT_CARVED;
}

export function getHairlineVariantLabel(id: HairlineVariantId): string {
  return HAIRLINE_VARIANTS.find(v => v.id === id)?.label ?? 'Standard';
}

export function getElectricVariantLabel(id: ElectricVariantId): string {
  return ELECTRIC_VARIANTS.find(v => v.id === id)?.label ?? 'Blue & Yellow';
}

export function getCarvedWoodLabel(id: CarvedWoodId): string {
  return CARVED_WOOD_PRESETS.find(v => v.id === id)?.label ?? 'Walnut';
}

interface VariantStore<TId extends string> {
  value: TId;
  hydrated: boolean;
  listeners: Set<(id: TId) => void>;
}

function createVariantController<TId extends string>(options: {
  storageKey: string;
  datasetKey: 'hairlineVariant' | 'electricVariant' | 'carvedWood';
  defaultValue: TId;
  normalize: (raw: unknown) => TId;
  label: string;
}) {
  const store: VariantStore<TId> = {
    value: options.defaultValue,
    hydrated: false,
    listeners: new Set()
  };

  const applyToDocument = (id: TId): void => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset[options.datasetKey] = id;
  };

  const hydrate = (): void => {
    if (store.hydrated) return;
    store.hydrated = true;
    if (typeof window === 'undefined') return;
    try {
      const stored = window.localStorage.getItem(options.storageKey);
      store.value = options.normalize(stored);
    } catch (err) {
      console.warn(
        `[board-variant] Failed to read ${options.label}:`,
        err instanceof Error ? err.message : String(err)
      );
      store.value = options.defaultValue;
    }
    applyToDocument(store.value);
  };

  const read = (): TId => {
    hydrate();
    return store.value;
  };

  const set = (nextId: TId): TId => {
    hydrate();
    const normalized = options.normalize(nextId);
    store.value = normalized;
    applyToDocument(normalized);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(options.storageKey, normalized);
      } catch (err) {
        console.warn(
          `[board-variant] Failed to persist ${options.label}:`,
          err instanceof Error ? err.message : String(err)
        );
      }
    }
    store.listeners.forEach(listener => listener(normalized));
    return normalized;
  };

  const reset = (): TId => set(options.defaultValue);

  const subscribe = (listener: (id: TId) => void): (() => void) => {
    hydrate();
    store.listeners.add(listener);
    return () => {
      store.listeners.delete(listener);
    };
  };

  return { hydrate, applyToDocument, read, set, reset, subscribe };
}

const hairlineController = createVariantController<HairlineVariantId>({
  storageKey: HAIRLINE_VARIANT_STORAGE_KEY,
  datasetKey: 'hairlineVariant',
  defaultValue: DEFAULT_HAIRLINE,
  normalize: normalizeHairlineVariantId,
  label: 'Hairline variant'
});

const electricController = createVariantController<ElectricVariantId>({
  storageKey: ELECTRIC_VARIANT_STORAGE_KEY,
  datasetKey: 'electricVariant',
  defaultValue: DEFAULT_ELECTRIC,
  normalize: normalizeElectricVariantId,
  label: 'Electric variant'
});

const carvedController = createVariantController<CarvedWoodId>({
  storageKey: CARVED_WOOD_STORAGE_KEY,
  datasetKey: 'carvedWood',
  defaultValue: DEFAULT_CARVED,
  normalize: normalizeCarvedWoodId,
  label: 'Carved wood preset'
});

export const applyHairlineVariantToDocument = hairlineController.applyToDocument;
export const readHairlineVariant = hairlineController.read;
export const setHairlineVariant = hairlineController.set;
export const resetHairlineVariant = hairlineController.reset;
export const subscribeHairlineVariant = hairlineController.subscribe;

export const applyElectricVariantToDocument = electricController.applyToDocument;
export const readElectricVariant = electricController.read;
export const setElectricVariant = electricController.set;
export const resetElectricVariant = electricController.reset;
export const subscribeElectricVariant = electricController.subscribe;

export const applyCarvedWoodToDocument = carvedController.applyToDocument;
export const readCarvedWoodPreset = carvedController.read;
export const setCarvedWoodPreset = carvedController.set;
export const resetCarvedWoodPreset = carvedController.reset;
export const subscribeCarvedWood = carvedController.subscribe;

export function hydrateBoardVariants(): void {
  hairlineController.hydrate();
  electricController.hydrate();
  carvedController.hydrate();
}

if (typeof window !== 'undefined') {
  hydrateBoardVariants();
}
