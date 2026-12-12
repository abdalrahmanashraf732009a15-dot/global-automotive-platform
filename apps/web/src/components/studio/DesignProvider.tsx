'use client';

/**
 * The design state for one studio screen (WP7).
 *
 * The stage and the controls are separate components in the page's layout, so the
 * design they share lives here, above both. One provider, one DesignConfig, one save.
 *
 * The saved copy is read on mount, never during render: the page prerenders, and a
 * server-rendered design would not match the browser's first paint.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_CONFIG,
  defaultConfigFor,
  validateConfig,
  type DesignConfig,
  type Model3D,
  type WheelAsset,
} from '@/lib/3d/config';
import { clearStoredDesign, readStoredDesign, writeStoredDesign } from '@/lib/3d/design-store';

export type SaveState = 'idle' | 'saved' | 'failed';

/**
 * One-shot instructions for the viewer that the page's own toolbar sends. The stage
 * owns the camera, so the toolbar cannot reach into it; it sends a command and the
 * stage applies it. `seq` makes two identical commands distinguishable, so pressing
 * zoom twice steps twice.
 */
export type ViewerCommand =
  { kind: 'zoom'; step: number } | { kind: 'toggle-pan' } | { kind: 'toggle-rotate' };

export type SentCommand = { seq: number; command: ViewerCommand };

type DesignContextValue = {
  config: DesignConfig;
  models: readonly Model3D[];
  wheels: readonly WheelAsset[];
  /** True once the stored design has been read, so the UI can avoid claiming either way. */
  restored: boolean;
  /** What validateConfig had to replace when it read the stored design. */
  restoreErrors: string[];
  saveState: SaveState;
  command: SentCommand | null;
  sendCommand: (command: ViewerCommand) => void;
  update: (
    patch: Partial<Omit<DesignConfig, 'paint'>> & { paint?: Partial<DesignConfig['paint']> },
  ) => void;
  selectModel: (modelId: string) => void;
  save: () => void;
  reset: () => void;
};

const DesignContext = createContext<DesignContextValue | null>(null);

export function useDesign(): DesignContextValue {
  const value = useContext(DesignContext);
  if (!value) throw new Error('useDesign must be used inside <DesignProvider>');
  return value;
}

export default function DesignProvider({
  models,
  wheels,
  children,
}: {
  models: readonly Model3D[];
  wheels: readonly WheelAsset[];
  children: ReactNode;
}) {
  const [config, setConfig] = useState<DesignConfig>(() =>
    models.length > 0 ? defaultConfigFor(models[0].id) : DEFAULT_CONFIG,
  );
  const [restored, setRestored] = useState(false);
  const [restoreErrors, setRestoreErrors] = useState<string[]>([]);
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [command, setCommand] = useState<SentCommand | null>(null);

  useEffect(() => {
    if (models.length === 0) {
      setRestored(true);
      return;
    }
    const stored = readStoredDesign(models);
    if (stored) {
      setConfig(stored.config);
      setRestoreErrors(stored.errors);
    }
    setRestored(true);
  }, [models]);

  const update = useCallback<DesignContextValue['update']>(
    (patch) => {
      setConfig((current) => {
        const next: DesignConfig = { ...current, ...patch, paint: { ...current.paint } };
        if (patch.paint) next.paint = { ...current.paint, ...patch.paint };
        /* validateConfig is the same gate the stored copy passes, so a control can never
         put the viewer into a state a saved design would be rejected for. */
        return validateConfig(next, models).config;
      });
      setSaveState('idle');
    },
    [models],
  );

  const selectModel = useCallback((modelId: string) => {
    setConfig((current) => ({
      ...current,
      modelId,
      /* The wheel design belongs to the car it was chosen for: a model without wheel
         anchors would otherwise keep a choice it cannot show. */
      wheels: 'original',
      /* The interior view only exists where the model has an interior. */
      view: 'exterior',
    }));
    setSaveState('idle');
  }, []);

  const sendCommand = useCallback((next: ViewerCommand) => {
    setCommand((current) => ({ seq: (current?.seq ?? 0) + 1, command: next }));
  }, []);

  const save = useCallback(() => {
    setSaveState(writeStoredDesign(config) ? 'saved' : 'failed');
  }, [config]);

  const reset = useCallback(() => {
    clearStoredDesign();
    setConfig(models.length > 0 ? defaultConfigFor(models[0].id) : DEFAULT_CONFIG);
    setSaveState('idle');
    setRestoreErrors([]);
  }, [models]);

  const value = useMemo<DesignContextValue>(
    () => ({
      config,
      models,
      wheels,
      restored,
      restoreErrors,
      saveState,
      command,
      sendCommand,
      update,
      selectModel,
      save,
      reset,
    }),
    [
      config,
      models,
      wheels,
      restored,
      restoreErrors,
      saveState,
      command,
      sendCommand,
      update,
      selectModel,
      save,
      reset,
    ],
  );

  return <DesignContext.Provider value={value}>{children}</DesignContext.Provider>;
}
