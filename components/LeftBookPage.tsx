'use client';

import type { Lesson, LessonProgress } from '@/lib/lessons';

interface LeftBookPageProps {
  lesson: Lesson;
  progress: LessonProgress;
  onSelectOption: (optionId: string) => void;
  onToggleFlap: () => void;
  getPointerDragDist: () => number;
}

export function LeftBookPage({
  lesson,
  progress,
  onSelectOption,
  onToggleFlap,
  getPointerDragDist,
}: LeftBookPageProps) {
  const totalItems = lesson.interactiveIds.length;
  const doneCount = progress.triggered.length;
  const answeredCorrect = progress.selectedOption === lesson.quiz.correct;

  return (
    <>
      <div>
        <div className="page-header">
          <span className="chapter-tag">{lesson.number} · الاقتصاد الجزئي</span>
          <span className="french-sub">{lesson.frenchTitle}</span>
        </div>

        <h1 className="lesson-title">{lesson.title}</h1>
        <p className="core-concept">{lesson.coreConcept}</p>

        <div className="formula-box">
          <span className="formula-label">{lesson.formulaLabel}</span>
          {lesson.formula}
        </div>

        <div className="vocab-section">
          <div className="section-kicker">المصطلحات الأساسية</div>
          <div className="vocab-grid">
            {lesson.vocab.map((item) => (
              <div key={item.term} className="vocab-item">
                <strong>{item.term}:</strong> {item.def}
              </div>
            ))}
          </div>
        </div>

        <div className="predict-box">
          <div className="section-kicker">اختبر فهمك السريع</div>
          <div className="predict-q">{lesson.quiz.question}</div>
          <div className="quiz-options">
            {lesson.quiz.options.map((opt) => {
              let cls = 'quiz-option';
              if (progress.selectedOption === opt.id) {
                cls += opt.id === lesson.quiz.correct ? ' selected-correct' : ' selected-wrong';
              } else if (progress.selectedOption && opt.id === lesson.quiz.correct) {
                cls += ' selected-correct';
              }
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={cls}
                  onClick={(e) => {
                    if (getPointerDragDist() > 10) return;
                    e.stopPropagation();
                    onSelectOption(opt.id);
                  }}
                >
                  {opt.text}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bottom-row">
        <div className="flap-wrapper">
          <div className="flap-underneath">
            <div className="flap-underneath-head">
              <span className="why-badge">لماذا؟ · التفسير الاقتصادي</span>
              <button
                type="button"
                className="flap-close-mini"
                onClick={(e) => {
                  if (getPointerDragDist() > 10) return;
                  e.stopPropagation();
                  onToggleFlap();
                }}
              >
                طيّ الغلاف
              </button>
            </div>
            <div>{lesson.why}</div>
          </div>

          <button
            type="button"
            className={`flap-cover ${progress.flapOpen ? 'open' : ''}`}
            aria-expanded={progress.flapOpen}
            onClick={(e) => {
              if (getPointerDragDist() > 10) return;
              e.stopPropagation();
              onToggleFlap();
            }}
          >
            <div>
              <div className="flap-title">لماذا؟ · التفسير الاقتصادي</div>
              <div className="flap-sub">
                {progress.selectedOption === null
                  ? 'اضغط هنا لقراءة التفسير في أي وقت'
                  : answeredCorrect
                    ? 'إجابة موفّقة · اضغط لعرض التعليل الكامل'
                    : 'اضغط لفتح التفسير ومعرفة السبب الصحيح'}
              </div>
            </div>
            <span className="flap-tab">افتح ▲</span>
          </button>
        </div>

        <div className="stamp-slot">
          <div className="stamp-hint">
            المجسمات
            <br />
            {doneCount} / {totalItems}
            <br />
            مختبرة
          </div>
          <div className={`stamp-ink ${progress.completed ? 'stamped' : ''}`}>
            <span>تم الإتقان</span>
            <span>الفصل 4</span>
          </div>
        </div>
      </div>
    </>
  );
}
