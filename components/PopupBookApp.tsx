'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { LESSONS, createInitialProgress, type LessonProgress } from '@/lib/lessons';
import { BookViewport, type BookViewportHandle, type ViewMode } from '@/components/BookViewport';
import { BookHud, type InspectedModelState } from '@/components/BookHud';

export function PopupBookApp() {
  const viewportHandleRef = useRef<BookViewportHandle>(null);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [viewMode, setViewMode] = useState<ViewMode>('overview');
  const [lessonProgress, setLessonProgress] = useState<LessonProgress[]>(createInitialProgress);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [isDemoPlaying, setIsDemoPlaying] = useState(false);
  const [demoCaption, setDemoCaption] = useState<string | null>(null);
  const [inspectedModel, setInspectedModel] = useState<InspectedModelState | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = () => setReducedMotion(mq.matches);
    const id = requestAnimationFrame(onChange);
    mq.addEventListener('change', onChange);
    return () => {
      cancelAnimationFrame(id);
      mq.removeEventListener('change', onChange);
    };
  }, []);

  useEffect(() => {
    document.body.classList.toggle('reduced-motion', reducedMotion);
    if (reducedMotion && isDemoPlaying) {
      viewportHandleRef.current?.stopDemo();
    }
  }, [reducedMotion, isDemoPlaying]);

  const handleGoToLesson = useCallback((idx: number) => {
    setTocOpen(false);
    setInspectedModel(null);
    viewportHandleRef.current?.goToLesson(idx);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        if (tocOpen) setTocOpen(false);
        else if (isDemoPlaying) viewportHandleRef.current?.stopDemo();
        else if (inspectedModel) setInspectedModel(null);
      } else if (e.key === 'ArrowLeft') {
        handleGoToLesson(currentIndex + 1);
      } else if (e.key === 'ArrowRight') {
        handleGoToLesson(currentIndex - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tocOpen, isDemoPlaying, inspectedModel, currentIndex, handleGoToLesson]);

  const handleSelectQuizOption = useCallback((lessonIdx: number, optionId: string) => {
    setLessonProgress((prev) =>
      prev.map((prog, idx) => (idx === lessonIdx ? { ...prog, selectedOption: optionId } : prog))
    );
  }, []);

  const handleToggleFlap = useCallback((lessonIdx: number) => {
    setLessonProgress((prev) =>
      prev.map((prog, idx) =>
        idx === lessonIdx ? { ...prog, flapOpen: !prog.flapOpen } : prog
      )
    );
  }, []);

  const handleTriggerModel = useCallback((lessonIdx: number, modelId: string): boolean => {
    let completedNow = false;
    setLessonProgress((prev) =>
      prev.map((prog, idx) => {
        if (idx !== lessonIdx) return prog;
        if (prog.triggered.includes(modelId)) return prog;
        const nextTriggered = [...prog.triggered, modelId];
        const totalNeeded = LESSONS[lessonIdx].interactiveIds.length;
        const nextCompleted = prog.completed || nextTriggered.length >= totalNeeded;
        if (nextCompleted && !prog.completed) {
          completedNow = true;
        }
        return {
          ...prog,
          triggered: nextTriggered,
          completed: nextCompleted,
        };
      })
    );
    return completedNow;
  }, []);

  const handleInspectModel = useCallback((lessonIdx: number, modelId: string | null) => {
    if (!modelId) {
      setInspectedModel(null);
      return;
    }
    setInspectedModel({ lessonIdx, modelId });
  }, []);

  const handleSelectViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    setTocOpen(false);
    if (isDemoPlaying) {
      viewportHandleRef.current?.stopDemo();
    }
    viewportHandleRef.current?.setViewMode(mode);
  }, [isDemoPlaying]);

  const handleToggleDemo = useCallback(() => {
    if (isDemoPlaying) {
      viewportHandleRef.current?.stopDemo();
    } else {
      setTocOpen(false);
      setInspectedModel(null);
      viewportHandleRef.current?.startDemo();
    }
  }, [isDemoPlaying]);

  const handleResetCamera = useCallback(() => {
    if (isDemoPlaying) {
      viewportHandleRef.current?.stopDemo();
    }
    setViewMode('overview');
    viewportHandleRef.current?.setViewMode('overview');
  }, [isDemoPlaying]);

  const handleDismissExplanation = useCallback(() => {
    if (isDemoPlaying) {
      viewportHandleRef.current?.stopDemo();
    }
    setDemoCaption(null);
    setInspectedModel(null);
  }, [isDemoPlaying]);

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      <BookViewport
        ref={viewportHandleRef}
        currentIndex={currentIndex}
        viewMode={viewMode}
        lessonProgress={lessonProgress}
        soundEnabled={soundEnabled}
        reducedMotion={reducedMotion}
        onLessonIndexChange={setCurrentIndex}
        onTransitioningChange={setIsTransitioning}
        onDemoPlayingChange={setIsDemoPlaying}
        onDemoCaptionChange={setDemoCaption}
        onInspectModel={handleInspectModel}
        onSelectQuizOption={handleSelectQuizOption}
        onToggleFlap={handleToggleFlap}
        onTriggerModel={handleTriggerModel}
      />

      <BookHud
        currentIndex={currentIndex}
        viewMode={viewMode}
        lessonProgress={lessonProgress}
        isTransitioning={isTransitioning}
        isDemoPlaying={isDemoPlaying}
        demoCaption={demoCaption}
        inspectedModel={inspectedModel}
        soundEnabled={soundEnabled}
        reducedMotion={reducedMotion}
        tocOpen={tocOpen}
        onToggleToc={() => setTocOpen((prev) => !prev)}
        onSelectLesson={handleGoToLesson}
        onSelectViewMode={handleSelectViewMode}
        onPrev={() => handleGoToLesson(currentIndex - 1)}
        onNext={() => handleGoToLesson(currentIndex + 1)}
        onToggleDemo={handleToggleDemo}
        onResetCamera={handleResetCamera}
        onToggleSound={() => setSoundEnabled((prev) => !prev)}
        onDismissExplanation={handleDismissExplanation}
      />
    </main>
  );
}
