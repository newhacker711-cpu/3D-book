'use client';

import { useEffect, useImperativeHandle, useRef, useState, forwardRef } from 'react';
import { createPortal } from 'react-dom';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS3DRenderer, CSS3DObject } from 'three/addons/renderers/CSS3DRenderer.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';

import { LESSONS, type LessonProgress } from '@/lib/lessons';
import { TactileAudio } from '@/lib/audio';
import {
  PAGE_H,
  PAGE_W,
  PAGE_Y,
  buildPopupSceneForLesson,
  createCurvedPageGeo,
  createDeskTexture,
  createPageEdgeTexture,
  detectSoftwareWebGL,
  disposeObject3D,
  drawRightPageInk,
  type InteractiveObject,
  type PopupTickFn,
} from '@/lib/three/book-builder';
import { LeftBookPage } from '@/components/LeftBookPage';

export type ViewMode = 'overview' | 'left' | 'right';

function getCameraPreset(
  mode: ViewMode,
  aspect: number
): { pos: THREE.Vector3; target: THREE.Vector3 } {
  const safeAspect = Math.max(aspect, 0.42);

  if (mode === 'left') {
    const target = new THREE.Vector3(-PAGE_W / 2 - 0.02, 0.24, 0.14);
    const scale = safeAspect < 0.85 ? Math.min(1.95, 0.88 / safeAspect) : 1;
    const offset = new THREE.Vector3(0, 5.95 * scale, 1.85 * scale);
    return { pos: target.clone().add(offset), target };
  }

  if (mode === 'right') {
    const target = new THREE.Vector3(PAGE_W / 2 + 0.02, 0.55, 0.08);
    const scale = safeAspect < 0.9 ? Math.min(1.9, 0.95 / safeAspect) : 1;
    const offset = new THREE.Vector3(0.05, 3.9 * scale, 3.95 * scale);
    return { pos: target.clone().add(offset), target };
  }

  // 'overview' - full spread framed cleanly on desktop and portrait phones
  const target = new THREE.Vector3(0.0, 0.22, 0.25);
  const scale = safeAspect < 1.15 ? Math.min(2.15, 1.18 / safeAspect) : 1;
  const offset = new THREE.Vector3(0.0, 7.05 * scale, 4.95 * scale);
  return { pos: target.clone().add(offset), target };
}

export interface BookViewportHandle {
  goToLesson: (newIdx: number) => void;
  startDemo: () => void;
  stopDemo: () => void;
  setViewMode: (mode: ViewMode, instant?: boolean) => void;
  resetCameraView: () => void;
}

interface BookViewportProps {
  currentIndex: number;
  viewMode: ViewMode;
  lessonProgress: LessonProgress[];
  soundEnabled: boolean;
  reducedMotion: boolean;
  onLessonIndexChange: (newIdx: number) => void;
  onTransitioningChange: (transitioning: boolean) => void;
  onDemoPlayingChange: (playing: boolean) => void;
  onDemoCaptionChange: (caption: string | null) => void;
  onInspectModel: (lessonIdx: number, modelId: string | null) => void;
  onSelectQuizOption: (lessonIdx: number, optionId: string) => void;
  onToggleFlap: (lessonIdx: number) => void;
  onTriggerModel: (lessonIdx: number, modelId: string) => boolean;
}

export const BookViewport = forwardRef<BookViewportHandle, BookViewportProps>(
  function BookViewport(
    {
      currentIndex,
      viewMode,
      lessonProgress,
      soundEnabled,
      reducedMotion,
      onLessonIndexChange,
      onTransitioningChange,
      onDemoPlayingChange,
      onDemoCaptionChange,
      onInspectModel,
      onSelectQuizOption,
      onToggleFlap,
      onTriggerModel,
    },
    ref
  ) {
    const viewportRef = useRef<HTMLDivElement>(null);
    const webglLayerRef = useRef<HTMLDivElement>(null);
    const css3dLayerRef = useRef<HTMLDivElement>(null);
    const [pageDomEl, setPageDomEl] = useState<HTMLDivElement | null>(null);
    const [webglLost, setWebglLost] = useState(false);

    const audioRef = useRef<TactileAudio | null>(null);
    const pointerDragDistRef = useRef(0);

    const stateRef = useRef({
      currentIndex,
      viewMode,
      reducedMotion,
      isTransitioning: false,
      isDemoPlaying: false,
    });
    stateRef.current.currentIndex = currentIndex;
    stateRef.current.viewMode = viewMode;
    stateRef.current.reducedMotion = reducedMotion;

    const callbacksRef = useRef({
      onLessonIndexChange,
      onTransitioningChange,
      onDemoPlayingChange,
      onDemoCaptionChange,
      onInspectModel,
      onTriggerModel,
    });
    callbacksRef.current = {
      onLessonIndexChange,
      onTransitioningChange,
      onDemoPlayingChange,
      onDemoCaptionChange,
      onInspectModel,
      onTriggerModel,
    };

    const sceneHandlesRef = useRef<{
      goToLesson: (idx: number) => void;
      startDemo: () => void;
      stopDemo: () => void;
      setViewMode: (mode: ViewMode, instant?: boolean) => void;
      resetCameraView: (onDone?: () => void) => void;
      setControlsDamping: (enabled: boolean) => void;
    } | null>(null);

    useEffect(() => {
      if (audioRef.current) {
        audioRef.current.enabled = soundEnabled;
      }
    }, [soundEnabled]);

    useEffect(() => {
      sceneHandlesRef.current?.setControlsDamping(!reducedMotion);
    }, [reducedMotion]);

    useImperativeHandle(ref, () => ({
      goToLesson: (newIdx: number) => sceneHandlesRef.current?.goToLesson(newIdx),
      startDemo: () => sceneHandlesRef.current?.startDemo(),
      stopDemo: () => sceneHandlesRef.current?.stopDemo(),
      setViewMode: (mode: ViewMode, instant?: boolean) =>
        sceneHandlesRef.current?.setViewMode(mode, instant),
      resetCameraView: () => sceneHandlesRef.current?.resetCameraView(),
    }));

    useEffect(() => {
      const viewport = viewportRef.current;
      const webglLayer = webglLayerRef.current;
      const css3dLayer = css3dLayerRef.current;
      if (!viewport || !webglLayer || !css3dLayer) return;

      const audio = new TactileAudio();
      audio.enabled = soundEnabled;
      audioRef.current = audio;

      const isSoftwareGl = detectSoftwareWebGL();

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0xd3c8b6);
      scene.fog = new THREE.Fog(0xd3c8b6, 18, 36);

      const width = viewport.clientWidth || window.innerWidth;
      const height = viewport.clientHeight || window.innerHeight;
      const initialAspect = width / height;
      const initialPreset = getCameraPreset(stateRef.current.viewMode, initialAspect);

      const camera = new THREE.PerspectiveCamera(38, initialAspect, 0.1, 60);
      camera.position.copy(initialPreset.pos);

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setSize(width, height);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.05;
      webglLayer.appendChild(renderer.domElement);

      const maxAnisotropy = isSoftwareGl ? 1 : Math.min(renderer.capabilities.getMaxAnisotropy(), 8);

      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const envTexture = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTexture;
      pmremGenerator.dispose();

      const cssRenderer = new CSS3DRenderer();
      cssRenderer.setSize(width, height);
      css3dLayer.appendChild(cssRenderer.domElement);

      const controls = new OrbitControls(camera, viewport);
      controls.target.copy(initialPreset.target);
      controls.enableDamping = !isSoftwareGl && !stateRef.current.reducedMotion;
      controls.dampingFactor = 0.075;
      controls.rotateSpeed = 0.72;
      controls.panSpeed = 0.75;
      controls.zoomSpeed = 0.85;
      controls.minDistance = 2.6;
      controls.maxDistance = 22.0;
      controls.minPolarAngle = 0.08;
      controls.maxPolarAngle = Math.PI * 0.45;
      controls.screenSpacePanning = false;

      const handleControlsChange = () => {
        controls.target.x = THREE.MathUtils.clamp(controls.target.x, -3.6, 3.6);
        controls.target.y = THREE.MathUtils.clamp(controls.target.y, 0.0, 2.2);
        controls.target.z = THREE.MathUtils.clamp(controls.target.z, -2.6, 2.6);
      };
      controls.addEventListener('change', handleControlsChange);

      const hemiLight = new THREE.HemisphereLight(0xfffdf8, 0xb5a58e, 1.48);
      scene.add(hemiLight);

      const sunLight = new THREE.DirectionalLight(0xfff1d6, 0.96);
      sunLight.position.set(-5.5, 8.5, 3.5);
      sunLight.castShadow = !isSoftwareGl;
      sunLight.shadow.mapSize.width = 2048;
      sunLight.shadow.mapSize.height = 2048;
      sunLight.shadow.camera.near = 1;
      sunLight.shadow.camera.far = 22;
      sunLight.shadow.camera.left = -7;
      sunLight.shadow.camera.right = 7;
      sunLight.shadow.camera.top = 7;
      sunLight.shadow.camera.bottom = -7;
      sunLight.shadow.bias = -0.0005;
      scene.add(sunLight);

      const fillLight = new THREE.DirectionalLight(0xdce8f7, 0.48);
      fillLight.position.set(5, 4, -3);
      scene.add(fillLight);

      const blindsGroup = new THREE.Group();
      const slatGeo = new THREE.BoxGeometry(0.14, 0.04, 14);
      const slatMat = new THREE.MeshBasicMaterial({
        color: 0x000000,
        colorWrite: false,
        depthWrite: false,
      });
      for (let i = -8; i <= -2; i++) {
        const slat = new THREE.Mesh(slatGeo, slatMat);
        slat.position.set(-2.6 + i * 0.65, 6.2, -1.5);
        slat.rotation.z = 0.35;
        slat.castShadow = !isSoftwareGl;
        blindsGroup.add(slat);
      }
      scene.add(blindsGroup);

      const desk = new THREE.Mesh(
        new THREE.PlaneGeometry(42, 42),
        new THREE.MeshStandardMaterial({
          map: createDeskTexture(maxAnisotropy),
          roughness: 0.92,
          metalness: 0.02,
        })
      );
      desk.rotation.x = -Math.PI / 2;
      desk.receiveShadow = true;
      scene.add(desk);

      const bookGroup = new THREE.Group();
      scene.add(bookGroup);

      const coverMat = new THREE.MeshStandardMaterial({
        color: 0xd49b35,
        roughness: 0.85,
        metalness: 0.04,
      });

      const leftBoard = new THREE.Mesh(
        new THREE.BoxGeometry(PAGE_W + 0.18, 0.08, PAGE_H + 0.24),
        coverMat
      );
      leftBoard.position.set(-(PAGE_W + 0.18) / 2 - 0.02, 0.04, 0);
      leftBoard.castShadow = true;
      leftBoard.receiveShadow = true;
      bookGroup.add(leftBoard);

      const rightBoard = new THREE.Mesh(
        new THREE.BoxGeometry(PAGE_W + 0.18, 0.08, PAGE_H + 0.24),
        coverMat
      );
      rightBoard.position.set((PAGE_W + 0.18) / 2 + 0.02, 0.04, 0);
      rightBoard.castShadow = true;
      rightBoard.receiveShadow = true;
      bookGroup.add(rightBoard);

      const spineBoard = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, PAGE_H + 0.24, 16, 1, false, Math.PI * 0.5, Math.PI),
        coverMat
      );
      spineBoard.rotation.x = Math.PI / 2;
      spineBoard.position.set(0, 0.08, 0);
      spineBoard.castShadow = true;
      bookGroup.add(spineBoard);

      const pageEdgeMat = new THREE.MeshStandardMaterial({
        map: createPageEdgeTexture(maxAnisotropy),
        roughness: 0.9,
      });
      const leftStack = new THREE.Mesh(new THREE.BoxGeometry(PAGE_W, 0.16, PAGE_H), pageEdgeMat);
      leftStack.position.set(-PAGE_W / 2 - 0.02, 0.15, 0);
      leftStack.castShadow = true;
      leftStack.receiveShadow = true;
      bookGroup.add(leftStack);

      const rightStack = new THREE.Mesh(new THREE.BoxGeometry(PAGE_W, 0.16, PAGE_H), pageEdgeMat);
      rightStack.position.set(PAGE_W / 2 + 0.02, 0.15, 0);
      rightStack.castShadow = true;
      rightStack.receiveShadow = true;
      bookGroup.add(rightStack);

      const penGroup = new THREE.Group();
      const penBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.05, 1.9, 14),
        new THREE.MeshStandardMaterial({ color: 0x1e242b, roughness: 0.35, metalness: 0.25 })
      );
      penBody.rotation.z = Math.PI / 2;
      penBody.castShadow = true;

      const penBand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.058, 0.058, 0.12, 14),
        new THREE.MeshStandardMaterial({ color: 0xd49b35, roughness: 0.25, metalness: 0.85 })
      );
      penBand.rotation.z = Math.PI / 2;
      penBand.position.x = 0.35;

      const penNib = new THREE.Mesh(
        new THREE.ConeGeometry(0.048, 0.28, 12),
        new THREE.MeshStandardMaterial({ color: 0xd49b35, roughness: 0.22, metalness: 0.9 })
      );
      penNib.rotation.z = -Math.PI / 2;
      penNib.position.x = 1.08;
      penNib.castShadow = true;

      penGroup.add(penBody, penBand, penNib);
      penGroup.position.set(4.55, 0.055, 1.15);
      penGroup.rotation.y = 0.28;
      scene.add(penGroup);

      const leftPageMesh = new THREE.Mesh(
        createCurvedPageGeo('left'),
        new THREE.MeshStandardMaterial({ color: 0xfaf6ee, roughness: 0.95 })
      );
      leftPageMesh.position.set(-PAGE_W / 2 - 0.02, PAGE_Y, 0);
      leftPageMesh.receiveShadow = true;
      bookGroup.add(leftPageMesh);

      const rightPageCanvas = document.createElement('canvas');
      rightPageCanvas.width = 1024;
      rightPageCanvas.height = 1344;
      const rightPageCtx = rightPageCanvas.getContext('2d')!;
      const rightPageTex = new THREE.CanvasTexture(rightPageCanvas);
      rightPageTex.colorSpace = THREE.SRGBColorSpace;
      rightPageTex.anisotropy = maxAnisotropy;

      const rightPageMesh = new THREE.Mesh(
        createCurvedPageGeo('right'),
        new THREE.MeshStandardMaterial({ map: rightPageTex, roughness: 0.95 })
      );
      rightPageMesh.position.set(PAGE_W / 2 + 0.02, PAGE_Y, 0);
      rightPageMesh.receiveShadow = true;
      bookGroup.add(rightPageMesh);

      const ribbonCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.14, PAGE_H / 2 - 0.2),
        new THREE.Vector3(0.02, 0.09, PAGE_H / 2 + 0.25),
        new THREE.Vector3(0.14, 0.02, PAGE_H / 2 + 0.65),
        new THREE.Vector3(0.26, 0.015, PAGE_H / 2 + 1.08),
      ]);
      const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 24, 0.045, 4, false);
      ribbonGeo.scale(1.6, 0.22, 1.0);
      const ribbonMesh = new THREE.Mesh(
        ribbonGeo,
        new THREE.MeshStandardMaterial({ color: 0x2b5b8c, roughness: 0.85 })
      );
      ribbonMesh.castShadow = true;
      bookGroup.add(ribbonMesh);

      const flipPagePivot = new THREE.Group();
      flipPagePivot.position.set(0, PAGE_Y + 0.02, 0);
      bookGroup.add(flipPagePivot);
      const flipPageMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(PAGE_W, PAGE_H, 16, 1),
        new THREE.MeshStandardMaterial({ color: 0xfaf6ee, side: THREE.DoubleSide, roughness: 0.9 })
      );
      flipPageMesh.rotation.x = -Math.PI / 2;
      flipPageMesh.position.x = PAGE_W / 2;
      flipPageMesh.visible = false;
      flipPageMesh.castShadow = true;
      flipPagePivot.add(flipPageMesh);

      const pageDom = document.createElement('div');
      pageDom.className = 'book-page-dom';
      const cssObject = new CSS3DObject(pageDom);
      cssObject.position.set(-PAGE_W / 2 - 0.02, PAGE_Y + 0.035, 0);
      cssObject.rotation.x = -Math.PI / 2;
      cssObject.scale.set(0.00515, 0.00515, 0.00515);
      bookGroup.add(cssObject);
      const portalInitId = requestAnimationFrame(() => setPageDomEl(pageDom));

      const popupStage = new THREE.Group();
      popupStage.position.set(PAGE_W / 2 + 0.02, PAGE_Y + 0.03, 0);
      bookGroup.add(popupStage);

      const interactiveObjects: InteractiveObject[] = [];

      const triggerInteractiveById = (id: string, showInspectCard = true) => {
        const target = interactiveObjects.find((obj) => obj.userData.interactiveId === id);
        if (target && target.userData.onTrigger) {
          audio.playClick(580);
          target.userData.onTrigger();
          const completedNow = callbacksRef.current.onTriggerModel(stateRef.current.currentIndex, id);
          if (completedNow) {
            audio.playStamp();
          }
          if (showInspectCard) {
            callbacksRef.current.onInspectModel(stateRef.current.currentIndex, id);
          }
        }
      };

      drawRightPageInk(
        rightPageCanvas,
        rightPageCtx,
        rightPageTex,
        LESSONS[stateRef.current.currentIndex],
        stateRef.current.currentIndex
      );

      let popupTick: PopupTickFn = buildPopupSceneForLesson(
        stateRef.current.currentIndex,
        popupStage,
        interactiveObjects,
        maxAnisotropy,
        () => stateRef.current.reducedMotion
      );

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let pointerDownPos = { x: 0, y: 0 };
      let lastHoverCheck = 0;

      let demoTimeline: gsap.core.Timeline | null = null;

      const animateCameraTo = (
        destPos: THREE.Vector3,
        destTarget: THREE.Vector3,
        duration = 0.72,
        onDone?: () => void
      ) => {
        gsap.killTweensOf(camera.position);
        gsap.killTweensOf(controls.target);

        if (stateRef.current.reducedMotion || duration <= 0) {
          camera.position.copy(destPos);
          controls.target.copy(destTarget);
          controls.update();
          onDone?.();
          return;
        }

        controls.enabled = false;
        gsap.to(camera.position, {
          x: destPos.x,
          y: destPos.y,
          z: destPos.z,
          duration,
          ease: 'power3.out',
        });
        gsap.to(controls.target, {
          x: destTarget.x,
          y: destTarget.y,
          z: destTarget.z,
          duration,
          ease: 'power3.out',
          onComplete: () => {
            controls.enabled = true;
            onDone?.();
          },
        });
      };

      const setViewMode = (mode: ViewMode, instant = false) => {
        const w = viewport.clientWidth || window.innerWidth;
        const h = viewport.clientHeight || window.innerHeight;
        const preset = getCameraPreset(mode, w / h);
        animateCameraTo(preset.pos, preset.target, instant ? 0 : 0.68);
      };

      const resetCameraView = (onDone?: () => void) => {
        const w = viewport.clientWidth || window.innerWidth;
        const h = viewport.clientHeight || window.innerHeight;
        const preset = getCameraPreset(stateRef.current.viewMode, w / h);
        animateCameraTo(preset.pos, preset.target, 0.7, onDone);
      };

      const stopDemo = () => {
        if (demoTimeline) {
          demoTimeline.kill();
          demoTimeline = null;
        }
        stateRef.current.isDemoPlaying = false;
        callbacksRef.current.onDemoPlayingChange(false);
        callbacksRef.current.onDemoCaptionChange(null);
        controls.enabled = true;
      };

      const startDemo = () => {
        if (stateRef.current.isDemoPlaying || stateRef.current.isTransitioning) return;
        stateRef.current.isDemoPlaying = true;
        callbacksRef.current.onDemoPlayingChange(true);
        callbacksRef.current.onInspectModel(stateRef.current.currentIndex, null);
        controls.enabled = false;

        const w = viewport.clientWidth || window.innerWidth;
        const h = viewport.clientHeight || window.innerHeight;
        const aspect = w / h;
        const zoomOutFactor = aspect < 0.85 ? 1.32 : 1;

        const steps = LESSONS[stateRef.current.currentIndex].choreography;
        demoTimeline = gsap.timeline({
          onComplete: () => {
            resetCameraView(() => stopDemo());
          },
        });

        steps.forEach((step) => {
          const targetVec = new THREE.Vector3(...step.target);
          const camVec = new THREE.Vector3(...step.camPos);
          const offset = camVec.clone().sub(targetVec).multiplyScalar(zoomOutFactor);
          const finalCam = targetVec.clone().add(offset);

          demoTimeline!.add(() => {
            callbacksRef.current.onDemoCaptionChange(step.caption);
            triggerInteractiveById(step.triggerId, false);
          });
          if (stateRef.current.reducedMotion) {
            demoTimeline!.add(() => {
              camera.position.copy(finalCam);
              controls.target.copy(targetVec);
              controls.update();
            });
            demoTimeline!.to({}, { duration: 2.1 });
          } else {
            demoTimeline!.to(camera.position, {
              x: finalCam.x,
              y: finalCam.y,
              z: finalCam.z,
              duration: step.duration,
              ease: 'power2.inOut',
            });
            demoTimeline!.to(
              controls.target,
              {
                x: targetVec.x,
                y: targetVec.y,
                z: targetVec.z,
                duration: step.duration,
                ease: 'power2.inOut',
              },
              '<'
            );
            demoTimeline!.to({}, { duration: 1.45 });
          }
        });
      };

      const goToLesson = (newIdx: number) => {
        if (
          newIdx < 0 ||
          newIdx >= LESSONS.length ||
          newIdx === stateRef.current.currentIndex ||
          stateRef.current.isTransitioning
        ) {
          return;
        }
        if (stateRef.current.isDemoPlaying) stopDemo();

        const forward = newIdx > stateRef.current.currentIndex;
        stateRef.current.isTransitioning = true;
        callbacksRef.current.onTransitioningChange(true);
        callbacksRef.current.onInspectModel(newIdx, null);
        controls.enabled = false;
        audio.playPageFlip();

        const finishSwap = () => {
          callbacksRef.current.onLessonIndexChange(newIdx);
          drawRightPageInk(
            rightPageCanvas,
            rightPageCtx,
            rightPageTex,
            LESSONS[newIdx],
            newIdx
          );
          popupTick = buildPopupSceneForLesson(
            newIdx,
            popupStage,
            interactiveObjects,
            maxAnisotropy,
            () => stateRef.current.reducedMotion
          );

          if (stateRef.current.reducedMotion) {
            popupStage.scale.y = 1;
            stateRef.current.isTransitioning = false;
            callbacksRef.current.onTransitioningChange(false);
            controls.enabled = true;
          } else {
            popupStage.scale.y = 0.01;
            gsap.to(popupStage.scale, {
              y: 1,
              duration: 0.56,
              ease: 'power3.out',
              onComplete: () => {
                stateRef.current.isTransitioning = false;
                callbacksRef.current.onTransitioningChange(false);
                controls.enabled = true;
              },
            });
          }
        };

        if (stateRef.current.reducedMotion) {
          finishSwap();
          return;
        }

        gsap.to(popupStage.scale, {
          y: 0.01,
          duration: 0.2,
          ease: 'power2.in',
          onComplete: () => {
            flipPageMesh.visible = true;
            flipPagePivot.rotation.z = forward ? 0 : Math.PI;
            gsap.to(flipPagePivot.rotation, {
              z: forward ? Math.PI : 0,
              duration: 0.46,
              ease: 'power2.inOut',
              onComplete: () => {
                flipPageMesh.visible = false;
                finishSwap();
              },
            });
          },
        });
      };

      sceneHandlesRef.current = {
        goToLesson,
        startDemo,
        stopDemo,
        setViewMode,
        resetCameraView,
        setControlsDamping: (enabled: boolean) => {
          controls.enableDamping = !isSoftwareGl && enabled;
        },
      };

      const onPointerDown = (e: PointerEvent) => {
        pointerDownPos = { x: e.clientX, y: e.clientY };
        pointerDragDistRef.current = 0;
        if (stateRef.current.isDemoPlaying) {
          stopDemo();
        }
      };

      const onPointerMove = (e: PointerEvent) => {
        const dx = e.clientX - pointerDownPos.x;
        const dy = e.clientY - pointerDownPos.y;
        pointerDragDistRef.current = Math.max(pointerDragDistRef.current, Math.hypot(dx, dy));

        if (e.pointerType === 'touch') return;
        const now = performance.now();
        if (now - lastHoverCheck < 50) return;
        lastHoverCheck = now;

        const rect = viewport.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveObjects, true);
        viewport.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
      };

      const onPointerUp = (e: PointerEvent) => {
        if (pointerDragDistRef.current > 10 || stateRef.current.isTransitioning) return;
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('.book-page-dom')) return;

        const rect = viewport.getBoundingClientRect();
        pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(interactiveObjects, true);
        if (hits.length > 0) {
          const hitId = hits[0].object.userData.interactiveId as string | undefined;
          if (hitId) triggerInteractiveById(hitId, true);
        }
      };

      viewport.addEventListener('pointerdown', onPointerDown);
      viewport.addEventListener('pointermove', onPointerMove);
      viewport.addEventListener('pointerup', onPointerUp);

      const onResize = () => {
        const w = viewport.clientWidth || window.innerWidth;
        const h = viewport.clientHeight || window.innerHeight;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        cssRenderer.setSize(w, h);
      };
      window.addEventListener('resize', onResize);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglLost(true);
      };
      const onContextRestored = () => {
        setWebglLost(false);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      let disposed = false;
      let frameId = 0;
      const clock = new THREE.Clock();

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (!gl || typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const syncState = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
          if (syncState === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const animate = () => {
        if (disposed) return;
        const delta = Math.min(clock.getDelta(), 0.05);
        const elapsed = clock.getElapsedTime();
        popupTick(elapsed, delta);

        controls.update();
        renderer.render(scene, camera);
        cssRenderer.render(scene, camera);

        if (isSoftwareGl) {
          afterDraw(animate);
        } else {
          frameId = requestAnimationFrame(animate);
        }
      };

      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
      animate();

      return () => {
        disposed = true;
        cancelAnimationFrame(portalInitId);
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        if (demoTimeline) demoTimeline.kill();
        gsap.killTweensOf(camera.position);
        gsap.killTweensOf(controls.target);
        gsap.killTweensOf(popupStage.scale);
        gsap.killTweensOf(flipPagePivot.rotation);

        viewport.removeEventListener('pointerdown', onPointerDown);
        viewport.removeEventListener('pointermove', onPointerMove);
        viewport.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('resize', onResize);
        controls.removeEventListener('change', handleControlsChange);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

        controls.dispose();
        disposeObject3D(scene);
        envTexture.dispose();
        renderer.dispose();
        audio.dispose();

        if (renderer.domElement.parentNode === webglLayer) {
          webglLayer.removeChild(renderer.domElement);
        }
        if (cssRenderer.domElement.parentNode === css3dLayer) {
          css3dLayer.removeChild(cssRenderer.domElement);
        }
        sceneHandlesRef.current = null;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const activeLesson = LESSONS[currentIndex];
    const activeProgress = lessonProgress[currentIndex];

    return (
      <div id="viewport" ref={viewportRef}>
        <div id="webgl-layer" ref={webglLayerRef} />
        <div id="css3d-layer" ref={css3dLayerRef} />

        {webglLost && (
          <div
            className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#CFC5B4] p-6 text-center text-[#1A1917]"
            dir="rtl"
          >
            <div className="max-w-md rounded-xl border border-[#1A1917]/20 bg-[#FAF6EE] p-6 shadow-lg">
              <h2 className="mb-2 text-xl font-bold">تعذر عرض المشهد ثلاثي الأبعاد</h2>
              <p className="text-sm text-[#5A554C]">
                توقف سياق WebGL مؤقتاً في المتصفح. أعد تحميل الصفحة لاستعادة الكتاب التفاعلي.
              </p>
            </div>
          </div>
        )}

        {pageDomEl &&
          createPortal(
            <LeftBookPage
              lesson={activeLesson}
              progress={activeProgress}
              getPointerDragDist={() => pointerDragDistRef.current}
              onSelectOption={(optId) => {
                const isCorrect = optId === activeLesson.quiz.correct;
                audioRef.current?.playClick(isCorrect ? 660 : 340);
                onSelectQuizOption(currentIndex, optId);
              }}
              onToggleFlap={() => {
                audioRef.current?.playPageFlip();
                onToggleFlap(currentIndex);
              }}
            />,
            pageDomEl
          )}
      </div>
    );
  }
);
