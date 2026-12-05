/** WebGL availability probe used before constructing a renderer. */
export function isWebGLAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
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
