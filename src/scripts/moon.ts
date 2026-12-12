import {
  bootCancelled,
  prepareFonts,
  onBootCancel,
  sceneState,
} from './page-resources';
import * as THREE from 'three';
import { mobileMoonLayout } from '../lib/lunar-layout.mjs';
import { erosionThreshold, clamp, smoothstep } from '../lib/erosion.mjs';
import { arrivalOpacity, lunarNotch, lunarTiming } from '../lib/lunar-flow.mjs';
import { inkAssignment, inkOwners } from '../lib/ink-samples.mjs';
import { sampleArrival } from './particle-targets';
import {
  surfaceVertex,
  surfaceFragment,
  flowVertex,
  flowFragment,
  inkCompositeFragment,
} from './lunar-shaders';
import { settle } from '../lib/motion.mjs';
import { createPreviewLoop } from '../lib/preview-loop.mjs';
import { mistBufferSize } from '../lib/lunar-render.mjs';
import { mistVertex, mistFragment, mistCompositeFragment } from './lunar-mist';

export function createMoon(canvas: HTMLCanvasElement) {
  const host = canvas.parentElement!;
  const journey = document.getElementById('orbit-journey')!;
  const phase = journey.querySelector<HTMLInputElement>('#lunar-phase')!;
  const controls = phase.closest<HTMLElement>('.phase-control')!;
  const phaseName = controls.querySelector<HTMLElement>('[data-phase-name]')!;
  let failed = false,
    textureReady = false,
    fontsReady = false,
    preparing = true;
  let stopFailed = () => {};
  const fallback = () => {
    failed = true;
    controls.hidden = true;
    host.dataset.fallback = 'true';
    host.dataset.ready = 'false';
    journey.dataset.static = 'true';
    sceneState(host, 'fallback');
    stopFailed();
  };
  if (bootCancelled()) {
    fallback();
    return () => {};
  }
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
    });
  } catch {
    fallback();
    return () => {};
  }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.7));
  renderer.debug.onShaderError = fallback;
  const scene = new THREE.Scene();
  const loop = createPreviewLoop(requestAnimationFrame, cancelAnimationFrame);
  let dirty = true,
    disposed = false;
  let wake = () => {};
  const arrival = journey.querySelector<HTMLElement>('.arrival')!;
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
  camera.position.z = 6;
  const group = new THREE.Group();
  scene.add(group);
  const texture = new THREE.TextureLoader().load(
    '/assets/moon.jpg',
    () => {
      if (failed || disposed) {
        texture.dispose();
        return;
      }
      textureReady = true;
      dirty = true;
      wake();
    },
    undefined,
    fallback,
  );
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  const uniforms = {
    uProgress: { value: 0 },
    uSpin: { value: 2.39 },
    uPhase: { value: phase.valueAsNumber / 100 },
    uTexture: { value: texture },
    uDpr: { value: renderer.getPixelRatio() },
    uTime: { value: 0 },
    uPaper: { value: 0 },
    uViewport: { value: new THREE.Vector2(1, 1) },
    uPointer: { value: new THREE.Vector2(-1000, -1000) },
    uMoon: { value: new THREE.Vector3(0, 0, 1) },
    uInk: { value: new THREE.Texture() },
  };
  const surface = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: surfaceVertex,
    fragmentShader: surfaceFragment,
  });
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1, 160, 100), surface);
  group.add(sphere);
  // One particle pool, material and wind field span the entire journey.
  // Seeds on the limb are already airborne; surface seeds join the same flow
  // as their matching surface region feathers away.
  const count = innerWidth < 700 ? 42000 : 96000;
  const ambientCount = Math.ceil(count * 0.42);
  let firstRelease = Infinity;
  const positions = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const flow = new Float32Array(count * 4);
  const targets = new Float32Array(count * 3);
  const targetColors = new Float32Array(count * 3);
  const inkUvs = new Float32Array(count * 2);
  const inkOwnerAttribute = new THREE.BufferAttribute(
    new Float32Array(count),
    1,
  );
  for (let i = 0; i < count; i++) {
    const random = (n: number) => {
      const value = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
      return value - Math.floor(value);
    };
    const ambient = i < ambientCount;
    const y = (random(1) * 2 - 1) * 0.97;
    const r = Math.sqrt(1 - y * y);
    const angle = random(2) * Math.PI;
    const x = ambient
      ? clamp(
          lunarNotch(y) + 0.07 + (random(2) - 0.5) * 0.32,
          -r + 0.002,
          r - 0.002,
        )
      : Math.cos(angle) * r;
    const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
    const seed = random(3);
    positions.set([x, y, z], i * 3);
    uvs.set(
      [Math.atan2(z, -x) / (2 * Math.PI) + 0.5, Math.acos(-y) / Math.PI],
      i * 2,
    );
    const threshold = erosionThreshold(x, y, z, seed);
    if (!ambient) firstRelease = Math.min(firstRelease, threshold - 0.075);
    flow.set([seed, random(4), Number(ambient), threshold], i * 4);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('aFlow', new THREE.BufferAttribute(flow, 4));
  const targetAttribute = new THREE.BufferAttribute(targets, 3);
  const colorAttribute = new THREE.BufferAttribute(targetColors, 3);
  const inkUvAttribute = new THREE.BufferAttribute(inkUvs, 2);
  geometry.setAttribute('aTarget', targetAttribute);
  geometry.setAttribute('aTargetColor', colorAttribute);
  geometry.setAttribute('aInkUv', inkUvAttribute);
  geometry.setAttribute('aInkOwner', inkOwnerAttribute);
  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: flowVertex,
    fragmentShader: flowFragment,
  });
  const points = new THREE.Points(geometry, material);
  points.renderOrder = 1;
  points.frustumCulled = false;
  group.add(points);
  const mistMaterial = new THREE.ShaderMaterial({
    uniforms,
    // Store straight alpha in the intermediate texture; blend only once when
    // compositing, so the cloud retains its existing opacity and milk colour.
    blending: THREE.NoBlending,
    depthWrite: false,
    depthTest: false,
    vertexShader: mistVertex,
    fragmentShader: mistFragment,
  });
  const mistScene = new THREE.Scene();
  const mistPlane = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mistMaterial);
  mistPlane.frustumCulled = false;
  mistScene.add(mistPlane);
  const mistTarget = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    stencilBuffer: false,
  });
  const mistComposite = new THREE.ShaderMaterial({
    uniforms: { uMist: { value: mistTarget.texture } },
    transparent: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: mistVertex,
    fragmentShader: mistCompositeFragment,
  });
  const mist = new THREE.Mesh(mistPlane.geometry, mistComposite);
  mist.frustumCulled = false;
  mist.renderOrder = 2;
  scene.add(mist);
  // During assembly, accumulate the SAME particle pool into a coverage buffer.
  // A final mask restores crisp glyph edges after the footprints have merged.
  // No fullscreen text is drawn into empty space and no extra particles run.
  const inkScene = new THREE.Scene();
  const inkGroup = new THREE.Group();
  const inkPoints = new THREE.Points(geometry, material);
  inkPoints.frustumCulled = false;
  inkGroup.add(inkPoints);
  inkScene.add(inkGroup);
  const inkTarget = new THREE.WebGLRenderTarget(1, 1, {
    depthBuffer: false,
    stencilBuffer: false,
  });
  const inkMaterial = new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uDust: { value: inkTarget.texture } },
    transparent: true,
    premultipliedAlpha: true,
    depthWrite: false,
    depthTest: false,
    vertexShader: mistVertex,
    fragmentShader: inkCompositeFragment,
  });
  const inkLayer = new THREE.Mesh(mistPlane.geometry, inkMaterial);
  inkLayer.frustumCulled = false;
  inkLayer.renderOrder = 1;
  scene.add(inkLayer);
  // Keep the erosion contour in the image plane; the wind sets the tail angle.
  // The lunar texture continues rotating independently through uSpin.
  group.rotation.set(0, 0, 0);
  canvas.dataset.particles = String(count);
  canvas.dataset.particleSystem = 'continuous-wind-to-content';
  const resize = () => {
    dirty = true;
    const w = host.clientWidth,
      h = host.clientHeight;
    renderer.setSize(w, h, false);
    inkTarget.setSize(
      Math.floor(w * renderer.getPixelRatio()),
      Math.floor(h * renderer.getPixelRatio()),
    );
    const mistSize = mistBufferSize(w, h, renderer.getPixelRatio());
    mistTarget.setSize(mistSize.width, mistSize.height);
    canvas.dataset.mistPixels = String(mistSize.width * mistSize.height);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const viewH = 2 * Math.tan(THREE.MathUtils.degToRad(17.5)) * 6,
      viewW = viewH * camera.aspect;
    const copy = journey.querySelector<HTMLElement>('.hero-copy')!;
    const header = document.querySelector<HTMLElement>('.site-header')!;
    // offsetTop excludes the scroll-driven title transform, so rotating a phone
    // or loading its fonts midway through the journey cannot shift the origin.
    const layout =
      w <= 720 && (w < 500 || h > 500)
        ? mobileMoonLayout(
            w,
            h,
            header.offsetHeight,
            copy.offsetTop,
            viewW,
            viewH,
          )
        : {
            radius: Math.min(viewH * 0.305, viewW * 0.188, (340 * viewH) / h),
            x: Math.min(viewW * 0.195, (324 * viewW) / w),
            y: -viewH * 0.005,
          };
    const { radius } = layout;
    group.scale.setScalar(radius);
    group.position.set(layout.x, layout.y, 0);
    inkGroup.position.copy(group.position);
    inkGroup.scale.copy(group.scale);
    const moonX = (0.5 + group.position.x / viewW) * w;
    const moonY = (0.5 - group.position.y / viewH) * h;
    const moonRadius = (radius / viewH) * h;
    host.style.setProperty('--luna-x', moonX + 'px');
    host.style.setProperty('--luna-y', moonY + 'px');
    host.style.setProperty('--luna-r', moonRadius + 'px');
    uniforms.uMoon.value.set(moonX, h - moonY, moonRadius);
    uniforms.uViewport.value.set(w, h);
    const { samples, mask } = sampleArrival(
      arrival,
      host,
      renderer.getPixelRatio(),
    );
    uniforms.uInk.value.dispose();
    const inkTexture = new THREE.CanvasTexture(mask);
    inkTexture.generateMipmaps = false;
    inkTexture.minFilter = THREE.LinearFilter;
    uniforms.uInk.value = inkTexture;
    if (samples.length) {
      const assignment = inkAssignment(samples.length, count);
      const owners = inkOwners(assignment, samples.length);
      inkOwnerAttribute.copyArray(owners);
      inkOwnerAttribute.needsUpdate = true;
      canvas.dataset.inkCarriers = String(
        owners.reduce((sum, owner) => sum + owner, 0),
      );
      for (let i = 0; i < count; i++) {
        const sample = samples[assignment[i]];
        targets.set(
          [(sample.x / w - 0.5) * viewW, (0.5 - sample.y / h) * viewH, 0],
          i * 3,
        );
        targetColors.set(sample.color, i * 3);
        inkUvs.set([sample.x / w, 1 - sample.y / h], i * 2);
      }
      targetAttribute.needsUpdate = true;
      colorAttribute.needsUpdate = true;
      inkUvAttribute.needsUpdate = true;
    }
    canvas.dataset.targetSamples = String(samples.length);
    wake();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();
  let active = true,
    visible = !document.hidden;
  let progress = 0,
    targetProgress = 0,
    velocity = 0;
  const bottom = journey.querySelector<HTMLElement>('.hero-bottom');
  const intro = journey.querySelector<HTMLElement>('.hero-copy');
  const indicator = document.getElementById('orbit-progress');
  const ornaments = journey.querySelectorAll<HTMLElement>('.orbital-lines');
  let measureScroll = true;
  const updatePresentation = () => {
    uniforms.uProgress.value = reduced.matches ? 0 : progress;
    const drawn =
      uniforms.uProgress.value * lunarTiming.erosionScale <= firstRelease
        ? ambientCount
        : count;
    geometry.setDrawRange(0, drawn);
    canvas.dataset.drawnParticles = String(drawn);
    points.visible = reduced.matches || progress < lunarTiming.gatherStart;
    inkLayer.visible =
      !reduced.matches &&
      progress >= lunarTiming.gatherStart &&
      progress < lunarTiming.handoffEnd;
    sphere.visible = reduced.matches || progress < 0.51;
    mist.visible = reduced.matches || progress < 0.7;
    const introOpacity = 1 - smoothstep(0.08, 0.4, progress);
    if (intro) {
      intro.inert = introOpacity < 0.15;
      intro.style.opacity = String(introOpacity);
      intro.style.transform = `translateY(${reduced.matches ? 0 : -progress * 65}px)`;
    }
    if (bottom) {
      bottom.style.opacity = String(introOpacity);
      bottom.inert = introOpacity < 0.15;
    }
    ornaments.forEach((el) => {
      el.style.opacity = String(introOpacity);
    });
    if (arrival) {
      arrival.style.opacity = String(
        reduced.matches
          ? smoothstep(0.55, 0.8, progress)
          : arrivalOpacity(progress),
      );
    }
    canvas.style.opacity = reduced.matches
      ? String(1 - smoothstep(0.25, 0.7, progress))
      : '1';
    if (arrival) {
      arrival.inert =
        progress < (reduced.matches ? 0.7 : lunarTiming.handoffEnd);
      arrival.setAttribute(
        'aria-hidden',
        String(progress < (reduced.matches ? 0.55 : lunarTiming.handoffEnd)),
      );
    }
    canvas.dataset.progress = progress.toFixed(4);
    canvas.dataset.targetProgress = targetProgress.toFixed(4);
    canvas.dataset.stage =
      progress < 0.08
        ? 'moon'
        : progress < 0.5
          ? 'weathering'
          : progress < lunarTiming.inkStart
            ? 'gathering'
            : progress < lunarTiming.handoffEnd
              ? 'forming-ink'
              : 'content';
    if (indicator) indicator.style.transform = `scaleX(${progress})`;
    host.dataset.active = String(active && visible);
  };
  const measure = () => {
    measureScroll = false;
    const rect = journey.getBoundingClientRect();
    targetProgress = clamp(
      -rect.top / Math.max(1, journey.offsetHeight - host.clientHeight),
    );
    canvas.dataset.targetProgress = targetProgress.toFixed(4);
    active = rect.bottom > 0 && rect.top < innerHeight;
    host.dataset.active = String(active && visible);
    if (reduced.matches || !active) {
      progress = targetProgress;
      velocity = 0;
    }
    dirty = true;
  };
  const sync = () => {
    measureScroll = true;
    wake();
  };
  let ambientTime = 0;
  let reportAt = 0,
    reportFrames = 0,
    reportCost = 0;
  let pointer: { x: number; y: number } | null = null;
  const draw = (dt: number, now: number) => {
    if (measureScroll) measure();
    if (
      failed ||
      !textureReady ||
      !fontsReady ||
      (!active && !preparing) ||
      !visible
    ) {
      loop.remove(draw);
      return;
    }
    if (pointer) {
      const rect = host.getBoundingClientRect();
      uniforms.uPointer.value.set(
        pointer.x - rect.left,
        rect.bottom - pointer.y,
      );
      sky.style.transform = `translate3d(${(pointer.x / rect.width - 0.5) * -14}px,${(pointer.y / rect.height - 0.5) * -10}px,0)`;
      pointer = null;
    }
    if (
      Math.abs(progress - targetProgress) > 0.00001 ||
      Math.abs(velocity) > 0.00001
    ) {
      const next = settle(progress, velocity, targetProgress, dt);
      progress = clamp(next.value);
      velocity = next.velocity;
      if (
        Math.abs(progress - targetProgress) < 0.00001 &&
        Math.abs(velocity) < 0.0001
      ) {
        progress = targetProgress;
        velocity = 0;
      }
      dirty = true;
    }
    if (dirty) updatePresentation();
    if (!reduced.matches) {
      // Stop axial rotation during erosion, while liberated grains keep flowing.
      const spinRate = 0.012 * (1 - smoothstep(0.005, 0.065, progress));
      uniforms.uSpin.value =
        (uniforms.uSpin.value + dt * spinRate) % (Math.PI * 2);
      ambientTime += dt;
    } else {
      uniforms.uPointer.value.set(-1000, -1000);
    }
    if (dirty || (!reduced.matches && progress < lunarTiming.inkEnd)) {
      uniforms.uTime.value = reduced.matches ? 0 : ambientTime;
      uniforms.uPaper.value = Number(
        document.documentElement.dataset.theme === 'paper',
      );
      const started = performance.now();
      if (mist.visible) {
        renderer.setRenderTarget(mistTarget);
        renderer.render(mistScene, camera);
        renderer.setRenderTarget(null);
      }
      if (inkLayer.visible) {
        renderer.setRenderTarget(inkTarget);
        renderer.render(inkScene, camera);
        renderer.setRenderTarget(null);
      }
      renderer.render(scene, camera);
      if (!failed) {
        preparing = false;
        host.dataset.ready = 'true';
        if (controls.hidden) controls.hidden = false;
        sceneState(host, 'ready');
      }
      if (dt === 0) {
        reportAt = now;
        reportFrames = reportCost = 0;
      } else reportFrames++;
      reportCost += performance.now() - started;
      if (now - reportAt >= 1000) {
        canvas.dataset.renderFps = (
          (reportFrames * 1000) /
          (now - reportAt)
        ).toFixed(1);
        canvas.dataset.renderMs = (reportCost / (reportFrames + 1)).toFixed(2);
        canvas.dataset.rotation = uniforms.uSpin.value.toFixed(5);
        canvas.dataset.flowTime = uniforms.uTime.value.toFixed(3);
        reportAt = now;
        reportFrames = reportCost = 0;
      }
    }
    dirty = false;
    const settling =
      Math.abs(progress - targetProgress) > 0.00001 ||
      Math.abs(velocity) > 0.00001;
    if (reduced.matches || (progress >= lunarTiming.inkEnd && !settling))
      loop.remove(draw);
  };
  wake = () => {
    if (
      !disposed &&
      !failed &&
      visible &&
      (active || measureScroll || preparing)
    )
      loop.add(draw);
  };
  const onVisibility = () => {
    visible = !document.hidden;
    host.dataset.active = String(active && visible);
    dirty = true;
    loop.suspend(!visible);
    if (visible) sync();
  };
  const onPointer = (event: PointerEvent) => {
    if (
      !active ||
      reduced.matches ||
      !finePointer.matches ||
      event.pointerType === 'touch'
    )
      return;
    if (progress < 0.4) pointer = { x: event.clientX, y: event.clientY };
  };
  const sky = host.querySelector<HTMLElement>('.observatory-sky')!;
  const onPointerLeave = () => {
    sky.style.transform = '';
    pointer = null;
    uniforms.uPointer.value.set(-1000, -1000);
  };
  const changePhase = () => {
    const n = phase.valueAsNumber;
    uniforms.uPhase.value = n / 100;
    const name =
      n >= 98 ? '满月' : n > 52 ? '盈凸月' : n >= 48 ? '上弦月' : '蛾眉月';
    phaseName.textContent = name;
    phase.setAttribute(
      'aria-valuetext',
      name +
        '，光照面积约 ' +
        Math.round((1 - Math.cos((Math.PI * n) / 100)) * 50) +
        '%',
    );
    dirty = true;
    wake();
  };
  phase.addEventListener('input', changePhase);
  changePhase();
  const onFonts = () => {
    if (!disposed) resize();
  };
  prepareFonts().then(() => {
    if (failed || disposed) return;
    fontsReady = true;
    onFonts();
    wake();
  });
  let themeRevision = 0;
  const themeObserver = new MutationObserver(() => {
    resize();
    const revision = ++themeRevision;
    // Pointer-light text also transitions color on a theme change. Re-sample
    // once those transitions settle rather than freezing an intermediate ink.
    const colors = arrival
      .getAnimations({ subtree: true })
      .filter(
        (animation) =>
          'transitionProperty' in animation &&
          ['color', 'border-color', 'border-top-color'].includes(
            String(animation.transitionProperty),
          ),
      );
    if (colors.length) {
      Promise.allSettled(colors.map((animation) => animation.finished)).then(
        () => {
          if (!disposed && revision === themeRevision) resize();
        },
      );
    }
  });
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  window.addEventListener('pointermove', onPointer, { passive: true });
  document.addEventListener('pointerleave', onPointerLeave);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', onVisibility);
  measure();
  progress = targetProgress;
  wake();
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    loop.dispose();
    phase.removeEventListener('input', changePhase);
    document.fonts.removeEventListener('loadingdone', onFonts);
    observer.disconnect();
    themeObserver.disconnect();
    window.removeEventListener('scroll', sync);
    window.removeEventListener('resize', sync);
    window.removeEventListener('pointermove', onPointer);
    document.removeEventListener('pointerleave', onPointerLeave);
    reduced.removeEventListener('change', sync);
    document.removeEventListener('visibilitychange', onVisibility);
    sphere.geometry.dispose();
    surface.dispose();
    geometry.dispose();
    material.dispose();
    mist.geometry.dispose();
    mistMaterial.dispose();
    mistComposite.dispose();
    mistTarget.dispose();
    inkTarget.dispose();
    inkMaterial.dispose();
    uniforms.uInk.value.dispose();
    texture.dispose();
    renderer.dispose();
  };
  stopFailed = dispose;
  onBootCancel(() => {
    if (preparing) fallback();
  });
  if (failed) dispose();
  return dispose;
}
