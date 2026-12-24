import type { Palette } from './palettes';
import { compositeFragment, heightFragment, vertex } from './shaders';
import { HISTORY } from './signal';

/** Height texture texels along the shorter screen side. */
const HEIGHT_DETAIL = 320;
/** Roughly 4K. Beyond this the canvas is upscaled. */
const MAX_PIXELS = 3840 * 2160;

export interface Frame {
  phase: readonly [number, number, number, number];
  drift: readonly [number, number];
  source: readonly [number, number];
  /** CSS pixels, plus strength. */
  pointer: { x: number; y: number; strength: number };
  history: Float32Array;
  swell: number;
  ripple: number;
  bloom: number;
  shimmer: number;
  levels: number;
  lattice: number;
  palette: Palette;
}

class Program {
  private readonly program: WebGLProgram;
  private readonly locations = new Map<string, WebGLUniformLocation | null>();

  constructor(
    private readonly gl: WebGL2RenderingContext,
    fragment: string,
  ) {
    this.program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(this.program, shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(`Shader failed to compile: ${gl.getShaderInfoLog(shader)}`);
      }
    }
    gl.linkProgram(this.program);
    if (!gl.getProgramParameter(this.program, gl.LINK_STATUS) && !gl.isContextLost()) {
      throw new Error(`Program failed to link: ${gl.getProgramInfoLog(this.program)}`);
    }
  }

  use(): void {
    this.gl.useProgram(this.program);
  }

  at(name: string): WebGLUniformLocation | null {
    let location = this.locations.get(name);
    if (location === undefined) {
      location = this.gl.getUniformLocation(this.program, name);
      this.locations.set(name, location);
    }
    return location;
  }
}

export class Renderer {
  private readonly gl: WebGL2RenderingContext;
  private height!: Program;
  private composite!: Program;
  private heightTexture!: WebGLTexture;
  private historyTexture!: WebGLTexture;
  private target!: WebGLFramebuffer;
  private heightSize: [number, number] = [0, 0];

  constructor(private readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      powerPreference: 'low-power',
    });
    if (!gl) throw new Error('WebGL2 is not available');
    this.gl = gl;
    this.createResources();
    canvas.addEventListener('webglcontextlost', (event) => event.preventDefault());
    canvas.addEventListener('webglcontextrestored', () => this.createResources());
  }

  private createResources(): void {
    const { gl } = this;
    if (!gl.getExtension('EXT_color_buffer_float')) {
      throw new Error('Float render targets are not available');
    }
    this.height = new Program(gl, heightFragment);
    this.composite = new Program(gl, compositeFragment);
    this.heightTexture = this.createTexture(gl.NEAREST); // 32-bit floats are not filterable
    this.historyTexture = this.createTexture(gl.LINEAR);
    this.target = gl.createFramebuffer()!;
    this.heightSize = [0, 0];
    gl.bindVertexArray(gl.createVertexArray());
  }

  private createTexture(filter: number): WebGLTexture {
    const { gl } = this;
    const texture = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return texture;
  }

  /** Matches the drawing buffer to the window. Returns device pixels per CSS pixel. */
  private resize(): number {
    const { gl, canvas } = this;
    const cssWidth = Math.max(1, window.innerWidth);
    const cssHeight = Math.max(1, window.innerHeight);
    const ratio = Math.min(window.devicePixelRatio || 1, Math.sqrt(MAX_PIXELS / (cssWidth * cssHeight)));
    const width = Math.max(1, Math.round(cssWidth * ratio));
    const height = Math.max(1, Math.round(cssHeight * ratio));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }

    const scale = HEIGHT_DETAIL / Math.min(width, height);
    const size: [number, number] = [Math.round(width * scale), Math.round(height * scale)];
    if (size[0] !== this.heightSize[0] || size[1] !== this.heightSize[1]) {
      this.heightSize = size;
      gl.bindTexture(gl.TEXTURE_2D, this.heightTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, size[0], size[1], 0, gl.RG, gl.FLOAT, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.heightTexture, 0);
    }
    return ratio;
  }

  draw(frame: Frame): void {
    const { gl, canvas, height, composite } = this;
    if (gl.isContextLost()) return;
    const ratio = this.resize();
    const unit = Math.min(window.innerWidth, window.innerHeight);
    const pointerX = (frame.pointer.x - window.innerWidth / 2) / unit;
    const pointerY = (window.innerHeight / 2 - frame.pointer.y) / unit;
    gl.activeTexture(gl.TEXTURE0);

    height.use();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.viewport(0, 0, ...this.heightSize);
    gl.bindTexture(gl.TEXTURE_2D, this.historyTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, HISTORY, 1, 0, gl.RED, gl.FLOAT, frame.history);
    gl.uniform2f(height.at('uResolution'), ...this.heightSize);
    gl.uniform3f(height.at('uPointer'), pointerX, pointerY, frame.pointer.strength);
    gl.uniform4f(height.at('uPhase'), ...frame.phase);
    gl.uniform2f(height.at('uDrift'), ...frame.drift);
    gl.uniform2f(height.at('uSource'), ...frame.source);
    gl.uniform1f(height.at('uSwell'), frame.swell);
    gl.uniform1f(height.at('uRipple'), frame.ripple);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    composite.use();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, this.heightTexture);
    gl.uniform2f(composite.at('uResolution'), canvas.width, canvas.height);
    gl.uniform3f(composite.at('uPointer'), pointerX, pointerY, frame.pointer.strength);
    gl.uniform1f(composite.at('uPixelRatio'), ratio);
    gl.uniform1f(composite.at('uLevels'), frame.levels);
    gl.uniform1f(composite.at('uLattice'), frame.lattice);
    gl.uniform1f(composite.at('uBloom'), frame.bloom);
    gl.uniform1f(composite.at('uShimmer'), frame.shimmer);
    gl.uniform3f(composite.at('uDeep'), ...frame.palette.deep);
    gl.uniform3f(composite.at('uRise'), ...frame.palette.rise);
    gl.uniform3f(composite.at('uLine'), ...frame.palette.line);
    gl.uniform3f(composite.at('uGlow'), ...frame.palette.glow);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
