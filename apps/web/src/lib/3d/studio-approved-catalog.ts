/**
 * Approved 3D Studio option catalogue (2026-12-31 design).
 *
 * Sixteen modification categories in dock order, each meeting the approved
 * minimum option count (paint 40+, wheels 24+, tyres 16+, tint 12+,
 * spoiler 18+, splitters 14+, bumpers 16+, grille 14+, lights 12+,
 * mirrors 12+, roof 10+, exhaust 14+, interior 20+, seats 16+,
 * environment 12+, lighting 10+). Every option carries the visual
 * parameters the studio stage applies immediately, so no option is a
 * dead button: choosing it changes the car on screen.
 *
 * This module carries ids and visual parameters only. The words a visitor
 * reads — category titles and option names — live in the message files
 * under studio.approvedCatalog, keyed by the same category and option ids,
 * so the i18n gate holds them to parity like every other string.
 */
export interface StudioOption {
  id: string;
  /** Swatch / main colour where the option has one. */
  color?: string;
  /** Numeric visual parameter (size, opacity, count, intensity…). */
  value?: number;
  /** Secondary visual parameter (style variant). */
  variant?: number;
  /**
   * Paint finish the option name itself promises (metallic/pearl/gloss/
   * matte). Picking such a paint sets design.finish in the same undo
   * step, so «Matte Blue» never renders gloss because the separate
   * finish control happened to be left on gloss.
   */
  finish?: string;
}

export interface StudioCategory {
  id: string;
  icon: string;
  options: StudioOption[];
}

const paintSwatches: string[] = [
  '#266ae9',
  '#12305c',
  '#7fb2e8',
  '#2a6bd4',
  '#0b1b33',
  '#f4f6f8',
  '#ffffff',
  '#c8ccd2',
  '#4a5058',
  '#9aa3ad',
  '#15171a',
  '#23262a',
  '#b00020',
  '#6e1423',
  '#d96c2c',
  '#e0a800',
  '#c19a3d',
  '#8c6239',
  '#5a3d2b',
  '#c2a97e',
  '#0e5a34',
  '#5c6633',
  '#7fc8a9',
  '#1f8a8c',
  '#5b3a8c',
  '#d98ca6',
  '#bcd6f2',
  '#33506e',
  '#8c2f39',
  '#3d5548',
  '#6b7280',
  '#e8eaec',
  '#a9c6e8',
  '#e8c4cf',
  '#d8c39a',
  '#b87333',
  '#1d6bfb',
  '#8fbf3f',
  '#c9a227',
  '#8a8378',
  '#5b7186',
  '#1d2126',
];

function series(
  prefix: string,
  count: number,
  colors?: string[],
  values?: number[],
): StudioOption[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i + 1}`,
    color: colors?.[i % colors.length],
    value: values?.[i % values.length],
    variant: i,
  }));
}

export const STUDIO_CATEGORIES: StudioCategory[] = [
  {
    id: 'paint',
    icon: 'M12 3c3.6 4.4 5.5 7 5.5 9.4a5.5 5.5 0 0 1-11 0C6.5 10 8.4 7.4 12 3Z',
    options: paintSwatches.map((color, i) => ({
      id: `paint-${i + 1}`,
      color,
      variant: i,
      /* Only the names that say a finish out loud carry one (see the
         approvedCatalog paint names): metallic blue, pearl white/blue/
         rose/black, gloss black, matte black/blue/red/green/grey/white.
         Every other shade leaves the visitor's finish choice alone. */
      finish: (
        {
          4: 'metallic',
          6: 'pearl',
          11: 'gloss',
          12: 'matte',
          28: 'matte',
          29: 'matte',
          30: 'matte',
          31: 'matte',
          32: 'matte',
          33: 'pearl',
          34: 'pearl',
          42: 'pearl',
        } as Record<number, string>
      )[i + 1],
    })),
  },
  {
    id: 'wheels',
    icon: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17zM12 9.4a2.6 2.6 0 1 0 0 5.2 2.6 2.6 0 0 0 0-5.2zM12 3.5v5.9M4.6 16.3l5-2.9M19.4 16.3l-5-2.9',
    /* 24 = 3 real designs (original/aero/spoke) × 4 rim colours × 2 rim
       finishes, matching the option names and the stage mapping. */
    options: Array.from({ length: 24 }, (_, i) => ({
      id: `wheel-${i + 1}`,
      color: ['#c8ccd2', '#15171a', '#b08d57', '#e8eaec'][Math.floor(i / 3) % 4],
      variant: i,
    })),
  },
  {
    id: 'tyres',
    icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 3v3M12 18v3M3 12h3M18 12h3',
    options: series('tyre', 16, ['#ffffff', '#e0a800', '#266ae9', '#b00020'], [0.8, 0.9, 1, 1.1]),
  },
  {
    id: 'tint',
    icon: 'M4 6h16v12H4zM4 12h16M12 6v12',
    options: Array.from({ length: 12 }, (_, i) => ({
      id: `tint-${i + 1}`,
      color: '#0b1b33',
      value: (i / 11) * 0.9,
      variant: i,
    })),
  },
  {
    id: 'spoiler',
    icon: 'M3 15h13M16 15l5-6M6 15v4M13 15v4',
    options: series('spoiler', 18, ['#15171a', '#266ae9', '#4a5058'], [0, 0.4, 0.7, 1, 1.3]),
  },
  {
    id: 'splitters',
    icon: 'M3 18h18M5 18l3-5h8l3 5',
    options: series('splitter', 14, ['#15171a', '#2b2f36', '#266ae9'], [0.5, 0.8, 1.1, 1.4]),
  },
  {
    id: 'bumpers',
    icon: 'M4 10h16v6H4zM7 13h4M13 13h4',
    options: series('bumper', 16, ['#15171a', '#266ae9', '#c8ccd2'], [0.6, 0.9, 1.2]),
  },
  {
    id: 'grille',
    icon: 'M5 5h14v14H5zM5 9.7h14M5 14.3h14M9.7 5v14M14.3 5v14',
    options: series('grille', 14, ['#c8ccd2', '#15171a', '#266ae9', '#e0a800']),
  },
  {
    id: 'lights',
    icon: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V16h7v-2.1A6 6 0 0 0 12 3Z',
    options: series('lights', 12, ['#ffe9a8', '#bcd6f2', '#ffffff', '#ff6b5e']),
  },
  {
    id: 'mirrors',
    icon: 'M6 5h9v9H6zM15 9l5-2v6l-5 1',
    options: series('mirror', 12, ['#266ae9', '#15171a', '#2b2f36', '#c8ccd2']),
  },
  {
    id: 'roof',
    icon: 'M4 16c2-6 6-9 12-9 3 0 5 2 6 5M4 16h18',
    options: series('roof', 10, ['#266ae9', '#15171a', '#7fb2e8', '#4a5058']),
  },
  {
    id: 'exhaust',
    icon: 'M4 14h9M13 10h7v8h-7zM17 13h.01',
    options: series('exhaust', 14, ['#c8ccd2', '#15171a', '#7a6a9c'], [1, 2, 4, 2, 0]),
  },
  {
    id: 'interior',
    icon: 'M5 19V9a2 2 0 0 1 2-2h4v7h8M5 19h14M19 14v5',
    /* Twenty distinct shades: cycling eight colours made interior-1,
       interior-9 and interior-17 draw the identical cabin. */
    options: series('interior', 20, [
      '#141416',
      '#4a4f57',
      '#c2a97e',
      '#8b5a2b',
      '#7a1f24',
      '#e6ddcb',
      '#266ae9',
      '#0e5a34',
      '#23262a',
      '#5b6472',
      '#d8c39a',
      '#a06a35',
      '#93333b',
      '#f2ead8',
      '#12305c',
      '#177245',
      '#33383f',
      '#8a8378',
      '#6e1423',
      '#33506e',
    ]),
  },
  {
    id: 'seats',
    icon: 'M7 3v10h9V5.5A2.5 2.5 0 0 0 13.5 3zM5 13h11a2 2 0 0 1 2 2v6M5 21h5',
    /* Sixteen distinct shades, same reason as interior above. */
    options: series('seats', 16, [
      '#7a1f24',
      '#141416',
      '#c2a97e',
      '#266ae9',
      '#e6ddcb',
      '#0e5a34',
      '#93333b',
      '#23262a',
      '#d8c39a',
      '#12305c',
      '#f2ead8',
      '#177245',
      '#6e1423',
      '#4a4f57',
      '#a06a35',
      '#33506e',
    ]),
  },
  {
    id: 'environment',
    icon: 'M4 18 9 9l4 6 3-4 4 7zM17.5 4.5a1.8 1.8 0 1 0 0 .01',
    options: series('env', 12, [
      '#f7faff',
      '#dbe7f5',
      '#f2dfba',
      '#cfe8f2',
      '#d8e4d8',
      '#e3e9f2',
      '#e8e2d8',
      '#16294a',
      '#f5d9c0',
      '#eef4fa',
      '#dcead8',
      '#e6ebf2',
    ]),
  },
  {
    id: 'lighting',
    icon: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M19.1 4.9 17 7M7 17l-2.1 2.1',
    options: series(
      'lighting',
      10,
      ['#ffffff', '#ffd9a0', '#7fa9ff', '#eaf1fd', '#ffb08a'],
      /* Ten distinct intensities: five values cycling made lighting-1
         and lighting-6 the same colour at the same strength. */
      [1, 0.85, 0.6, 0.95, 0.75, 0.92, 0.78, 0.55, 0.88, 0.68],
    ),
  },
];

export const STUDIO_DEFAULTS: Record<string, string> = {
  ...Object.fromEntries(STUDIO_CATEGORIES.map((c) => [c.id, c.options[0].id])),
  /* The approved design opens on the dark night-city studio, so the
     environment default is city night (env-8), not the white studio. */
  environment: 'env-8',
};
