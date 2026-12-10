'use client';

import { AnimatePresence, motion } from 'motion/react';
import {
  BookOpen,
  Box,
  ChevronLeft,
  ChevronRight,
  FileText,
  List,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { LESSONS, type LessonProgress } from '@/lib/lessons';
import type { ViewMode } from '@/components/BookViewport';

export interface InspectedModelState {
  lessonIdx: number;
  modelId: string;
}

interface BookHudProps {
  currentIndex: number;
  viewMode: ViewMode;
  lessonProgress: LessonProgress[];
  isTransitioning: boolean;
  isDemoPlaying: boolean;
  demoCaption: string | null;
  inspectedModel: InspectedModelState | null;
  soundEnabled: boolean;
  reducedMotion: boolean;
  tocOpen: boolean;
  onToggleToc: () => void;
  onSelectLesson: (idx: number) => void;
  onSelectViewMode: (mode: ViewMode) => void;
  onPrev: () => void;
  onNext: () => void;
  onToggleDemo: () => void;
  onResetCamera: () => void;
  onToggleSound: () => void;
  onDismissExplanation: () => void;
}

export function BookHud({
  currentIndex,
  viewMode,
  lessonProgress,
  isTransitioning,
  isDemoPlaying,
  demoCaption,
  inspectedModel,
  soundEnabled,
  reducedMotion,
  tocOpen,
  onToggleToc,
  onSelectLesson,
  onSelectViewMode,
  onPrev,
  onNext,
  onToggleDemo,
  onResetCamera,
  onToggleSound,
  onDismissExplanation,
}: BookHudProps) {
  const currentLesson = LESSONS[currentIndex];
  const detail =
    inspectedModel !== null
      ? LESSONS[inspectedModel.lessonIdx]?.modelDetails[inspectedModel.modelId] ?? null
      : null;

  const activeCard = demoCaption
    ? {
        title: `${currentLesson.shortTitle} · عرض موجّه`,
        metric: null as string | null,
        body: demoCaption,
      }
    : detail
      ? {
          title: detail.title,
          metric: detail.metric,
          body: detail.explanation,
        }
      : null;

  return (
    <>
      <div id="top-overlay">
        <AnimatePresence mode="wait">
          {activeCard && (
            <motion.div
              key={activeCard.title + activeCard.body}
              className="explanation-card"
              initial={reducedMotion ? false : { opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.2, ease: 'easeOut' }}
              role="status"
              aria-live="polite"
            >
              <div className="explanation-head">
                <span className="explanation-title">{activeCard.title}</span>
                <button
                  type="button"
                  className="explanation-close"
                  aria-label="إغلاق الشرح"
                  onClick={onDismissExplanation}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
              {activeCard.metric && (
                <div className="explanation-metric">{activeCard.metric}</div>
              )}
              <div className="explanation-body">{activeCard.body}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div
        id="toc-drawer"
        className={tocOpen ? 'open' : ''}
        role="dialog"
        aria-label="فهرس الدروس"
        aria-hidden={!tocOpen}
      >
        <div className="toc-header">الفصل 4 · المرونات وأنواع السلع</div>
        <div id="toc-list">
          {LESSONS.map((lesson, idx) => {
            const prog = lessonProgress[idx];
            const doneText = prog.completed
              ? '✓ تم الإتقان'
              : `${prog.triggered.length}/${lesson.interactiveIds.length}`;
            return (
              <button
                key={lesson.id}
                type="button"
                className={`toc-item ${idx === currentIndex ? 'current' : ''}`}
                onClick={() => onSelectLesson(idx)}
              >
                <span>
                  {idx + 1}. {lesson.title}
                </span>
                <span className="toc-badge">{doneText}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div id="bottom-dock">
        <nav id="bottom-hud" aria-label="أدوات التحكم في الكتاب">
          <button
            type="button"
            className={`hud-btn ${tocOpen ? 'active' : ''}`}
            id="btn-toc"
            title="فهرس الدروس"
            aria-label="فهرس الدروس"
            aria-expanded={tocOpen}
            onClick={onToggleToc}
          >
            <List className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="hud-divider" />

          <button
            type="button"
            className="hud-btn"
            id="btn-prev"
            title="الدرس السابق"
            aria-label="الدرس السابق"
            disabled={currentIndex === 0 || isTransitioning}
            onClick={onPrev}
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>

          <span className="hud-title" id="hud-lesson-title">
            {currentLesson.shortTitle}
          </span>

          <button
            type="button"
            className="hud-btn"
            id="btn-next"
            title="الدرس التالي"
            aria-label="الدرس التالي"
            disabled={currentIndex === LESSONS.length - 1 || isTransitioning}
            onClick={onNext}
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          <div className="hud-divider" />

          <div className="view-segment" role="group" aria-label="زاوية العرض">
            <button
              type="button"
              className={`view-seg-btn ${viewMode === 'overview' ? 'active' : ''}`}
              onClick={() => onSelectViewMode('overview')}
              title="عرض الكتاب كاملاً"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span>الكل</span>
            </button>
            <button
              type="button"
              className={`view-seg-btn ${viewMode === 'left' ? 'active' : ''}`}
              onClick={() => onSelectViewMode('left')}
              title="التركيز على صفحة الشرح"
            >
              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
              <span>الشرح</span>
            </button>
            <button
              type="button"
              className={`view-seg-btn ${viewMode === 'right' ? 'active' : ''}`}
              onClick={() => onSelectViewMode('right')}
              title="التركيز على المجسمات ثلاثية الأبعاد"
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              <span>المجسمات</span>
            </button>
          </div>

          <div className="hud-divider" />

          <button
            type="button"
            className={`hud-btn ${isDemoPlaying ? 'active' : ''}`}
            id="btn-play"
            title={isDemoPlaying ? 'إيقاف العرض التوضيحي' : 'تشغيل العرض التوضيحي'}
            onClick={onToggleDemo}
          >
            {isDemoPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hud-btn-label-desktop">إيقاف</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hud-btn-label-desktop">عرض</span>
              </>
            )}
          </button>

          <button
            type="button"
            className="hud-btn"
            id="btn-reset"
            title="إعادة ضبط الكاميرا"
            aria-label="إعادة ضبط الكاميرا"
            onClick={onResetCamera}
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            className={`hud-btn ${soundEnabled ? 'active' : ''}`}
            id="btn-sound"
            title="تبديل الصوت"
            aria-label={soundEnabled ? 'كتم الصوت' : 'تشغيل الصوت'}
            aria-pressed={soundEnabled}
            onClick={onToggleSound}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </nav>
      </div>
    </>
  );
}
