/** WebGL availability probe used before constructing a renderer. */
export function isWebGLAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

/**
 * Whether the browser exposes the WebGL API at all, without asking for a context.
 *
 * Creating a context is the expensive half: on a machine with no GPU, getContext('webgl2')
 * initialises SwiftShader synchronously. Measured on /en/studio, the mount-time probe that
 * did exactly that cost 895 ms of total blocking time, 79% of the page's TBT, for every
 * visitor before they had asked for anything. Reading two globals costs nothing, and a
 * browser that exposes neither constructor can never hand back a context.
 *
 * This is a capability hint, not proof. A browser can expose the constructors and still
 * refuse a context: policy, a GPU blocklist, or a canvas whose getContext is stubbed out.
 * That is why the real probe, isWebGLAvailable(), runs when the visitor asks for the
 * viewer rather than here.
 */
export function hasWebGLApi(): boolean {
  const w = window as unknown as Record<string, unknown>;
  return (
    typeof w.WebGL2RenderingContext !== 'undefined' ||
    typeof w.WebGLRenderingContext !== 'undefined'
  );
}

export type WebGLProbe = {
  webgl2: boolean;
  webgl: boolean;
  renderer: string;
  vendor: string;
  /** The message thrown while probing, when the probe itself threw. */
  error: string | null;
};

/**
 * The diagnostic probe: not just "can we get a context" but what answered. It is what a
 * refusal has to print, because "the 3D preview is not available" tells a visitor nothing
 * and tells us nothing.
 */
export function probeWebGL(): WebGLProbe {
  const out: WebGLProbe = {
    webgl2: false,
    webgl: false,
    renderer: 'not available',
    vendor: 'not available',
    error: null,
  };
  try {
    const c = document.createElement('canvas');
    const read = (gl: WebGLRenderingContext | WebGL2RenderingContext) => {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        out.renderer = String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL));
        out.vendor = String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL));
      } else {
        out.renderer = String(gl.getParameter(gl.RENDERER));
        out.vendor = String(gl.getParameter(gl.VENDOR));
      }
    };
    const gl2 = c.getContext('webgl2') as WebGL2RenderingContext | null;
    if (gl2) {
      out.webgl2 = true;
      read(gl2);
    } else {
      const gl1 = c.getContext('webgl') as WebGLRenderingContext | null;
      if (gl1) {
        out.webgl = true;
        read(gl1);
      }
    }
  } catch (e) {
    out.error = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
  }
  return out;
}

/** Device identity as the device itself reports it, for attaching numbers to silicon. */
export async function deviceIdentity(): Promise<{ model: string; ua: string }> {
  const ua = navigator.userAgent;
  const uaData = (
    navigator as Navigator & {
      userAgentData?: { getHighEntropyValues?: (h: string[]) => Promise<{ model?: string }> };
    }
  ).userAgentData;
  if (uaData?.getHighEntropyValues) {
    try {
      const high = await uaData.getHighEntropyValues(['model']);
      if (high.model) return { model: `${high.model} — ${ua}`, ua };
    } catch {
      /* the UA string is enough */
    }
  }
  return { model: ua, ua };
}
