import type {
  EssayGradingStatus,
  Exam,
  ExamAnalysisQuestionItem,
  ExamQuestionAnalysisStatus,
  ExamResult,
  OptionKey,
  Participant,
  Question,
  QuestionType,
  Subject,
} from '../types/cbt';
import { sortExamsBySession } from './cbt-logic';

export interface ExamAnalysisScoreStatus {
  hasEssays: boolean;
  essayTotal: number;
  essayGraded: number;
  essayUngraded: number;
  essayGradingStatus: EssayGradingStatus;
  isProvisional: boolean;
  finalScore: number;
  scoreLabel: 'Nilai Sementara' | 'Nilai Final';
  statusBadgeLabel: 'MENUNGGU KOREKSI ESAI' | 'NILAI FINAL';
  gradingSummaryText: string;
}

export function resolveAnalysisScoreStatus(
  result: Pick<
    ExamResult,
    'final_score' | 'essay_total' | 'essay_graded' | 'essay_grading_status'
  >,
  items?: Pick<ExamAnalysisQuestionItem, 'question_type' | 'essay_score'>[]
): ExamAnalysisScoreStatus {
  const essayItems = items ? items.filter((item) => item.question_type === 'essay') : null;

  const essayTotal = Math.max(
    0,
    result.essay_total !== null && result.essay_total !== undefined
      ? Number(result.essay_total)
      : essayItems
      ? essayItems.length
      : 0
  );

  const rawEssayGraded = Math.max(
    0,
    result.essay_graded !== null && result.essay_graded !== undefined
      ? Number(result.essay_graded)
      : essayItems
      ? essayItems.filter(
          (item) => item.essay_score !== null && item.essay_score !== undefined
        ).length
      : 0
  );

  const essayGraded = essayTotal > 0 ? Math.min(rawEssayGraded, essayTotal) : 0;
  const essayUngraded = Math.max(0, essayTotal - essayGraded);

  const essayGradingStatus: EssayGradingStatus =
    essayTotal === 0
      ? 'none'
      : essayUngraded === 0 && result.essay_grading_status !== 'pending'
      ? 'graded'
      : 'pending';

  const isProvisional = essayTotal > 0 && (essayUngraded > 0 || essayGradingStatus === 'pending');
  const finalScore = Number(result.final_score ?? 0);

  return {
    hasEssays: essayTotal > 0,
    essayTotal,
    essayGraded,
    essayUngraded,
    essayGradingStatus,
    isProvisional,
    finalScore,
    scoreLabel: isProvisional ? 'Nilai Sementara' : 'Nilai Final',
    statusBadgeLabel: isProvisional ? 'MENUNGGU KOREKSI ESAI' : 'NILAI FINAL',
    gradingSummaryText:
      essayTotal === 0
        ? 'Tidak ada soal esai'
        : `Sudah dikoreksi: ${essayGraded} · Belum dikoreksi: ${essayUngraded} (dari ${essayTotal} soal)`,
  };
}

export interface ExamAnalysisParticipantRow {
  session_id: string;
  result_id: string;
  exam_id: string;
  participant_id: string;
  exam_number: string;
  nisn: string;
  full_name: string;
  class_name: string;
  final_score: number;
  total_questions: number;
  total_correct: number;
  total_wrong: number;
  total_empty: number;
  essay_total: number;
  essay_graded: number;
  essay_ungraded: number;
  essay_grading_status: EssayGradingStatus;
  is_provisional: boolean;
  passing_status: 'Lulus' | 'Belum Lulus';
  integrity_status: 'Normal' | 'Dicurigai Curang';
  completed_at: string;
}

export function getExamsForSubject(
  exams: Exam[],
  subjectId: number | null,
  subjects: Subject[]
): Exam[] {
  if (!subjectId) return [];
  const selectedSubject = subjects.find((s) => s.id === subjectId);
  const normalizedSubjectName = selectedSubject?.subject_name.trim().toLowerCase() || '';

  const matching = exams.filter((exam) => {
    if (exam.mata_pelajaran_id !== null && exam.mata_pelajaran_id !== undefined) {
      return Number(exam.mata_pelajaran_id) === subjectId;
    }
    if (!normalizedSubjectName) return false;
    return exam.subject_name.trim().toLowerCase() === normalizedSubjectName;
  });

  return sortExamsBySession(matching);
}

export function getAnalysisParticipantsForExam(
  examId: string,
  results: ExamResult[],
  participants: Participant[]
): ExamAnalysisParticipantRow[] {
  if (!examId) return [];
  const participantMap = new Map(participants.map((p) => [p.id, p]));

  return results
    .filter((result) => result.exam_id === examId)
    .map((result): ExamAnalysisParticipantRow => {
      const participant = participantMap.get(result.participant_id);
      const scoreStatus = resolveAnalysisScoreStatus(result);

      return {
        session_id: result.session_id,
        result_id: result.id,
        exam_id: result.exam_id,
        participant_id: result.participant_id,
        exam_number: participant?.exam_number || '-',
        nisn: participant?.nisn || '',
        full_name: participant?.full_name || 'Peserta Tidak Ditemukan',
        class_name: participant?.class_name || '-',
        final_score: scoreStatus.finalScore,
        total_questions: Number(result.total_questions ?? 0),
        total_correct: Number(result.total_correct ?? 0),
        total_wrong: Number(result.total_wrong ?? 0),
        total_empty: Number(result.total_empty ?? 0),
        essay_total: scoreStatus.essayTotal,
        essay_graded: scoreStatus.essayGraded,
        essay_ungraded: scoreStatus.essayUngraded,
        essay_grading_status: scoreStatus.essayGradingStatus,
        is_provisional: scoreStatus.isProvisional,
        passing_status: result.passing_status,
        integrity_status: result.integrity_status,
        completed_at: result.completed_at,
      };
    })
    .sort((a, b) => {
      const clsCmp = a.class_name.localeCompare(b.class_name, 'id');
      if (clsCmp !== 0) return clsCmp;
      return a.full_name.localeCompare(b.full_name, 'id');
    });
}

export function getRelevantClassesForExam(rows: ExamAnalysisParticipantRow[]): string[] {
  return Array.from(
    new Set(rows.map((row) => row.class_name.trim()).filter((cls) => Boolean(cls) && cls !== '-'))
  ).sort((a, b) => a.localeCompare(b, 'id'));
}

export function filterExamAnalysisRows(
  rows: ExamAnalysisParticipantRow[],
  selectedClass: string,
  searchQuery: string
): ExamAnalysisParticipantRow[] {
  const q = searchQuery.trim().toLowerCase();
  return rows.filter((row) => {
    if (selectedClass !== 'all' && row.class_name !== selectedClass) {
      return false;
    }
    if (!q) return true;
    return (
      row.full_name.toLowerCase().includes(q) ||
      row.exam_number.toLowerCase().includes(q) ||
      row.nisn.toLowerCase().includes(q) ||
      row.class_name.toLowerCase().includes(q)
    );
  });
}

export function paginateList<T>(
  items: T[],
  page: number,
  pageSize: number
): {
  items: T[];
  page: number;
  totalPages: number;
  totalItems: number;
} {
  const safeSize = Math.max(1, pageSize);
  const totalPages = Math.max(1, Math.ceil(items.length / safeSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = (safePage - 1) * safeSize;
  return {
    items: items.slice(start, start + safeSize),
    page: safePage,
    totalPages,
    totalItems: items.length,
  };
}

export function buildQuestionAnalysisItem(
  question: Question,
  answer?: {
    selected_option?: string | null;
    answer_text?: string | null;
    essay_score?: number | null;
    essay_feedback?: string | null;
    graded_at?: string | null;
  } | null
): ExamAnalysisQuestionItem {
  const qType: QuestionType = question.question_type === 'essay' ? 'essay' : 'multiple_choice';
  const rawSelected = typeof answer?.selected_option === 'string' ? answer.selected_option.trim().toUpperCase() : '';
  const selectedOption: OptionKey | null =
    rawSelected === 'A' || rawSelected === 'B' || rawSelected === 'C' || rawSelected === 'D'
      ? (rawSelected as OptionKey)
      : null;

  const rawCorrect =
    typeof question.correct_answer === 'string' ? question.correct_answer.trim().toUpperCase() : '';
  const correctAnswer: OptionKey | null =
    qType === 'multiple_choice' &&
    (rawCorrect === 'A' || rawCorrect === 'B' || rawCorrect === 'C' || rawCorrect === 'D')
      ? (rawCorrect as OptionKey)
      : null;

  const answerText = typeof answer?.answer_text === 'string' ? answer.answer_text : '';
  const essayScore =
    answer?.essay_score !== null && answer?.essay_score !== undefined
      ? Number(answer.essay_score)
      : null;
  const essayFeedback = typeof answer?.essay_feedback === 'string' ? answer.essay_feedback : '';
  const gradedAt = typeof answer?.graded_at === 'string' ? answer.graded_at : null;
  const weight = Number(question.score_weight) > 0 ? Number(question.score_weight) : 1;

  const isAnswered = qType === 'essay' ? answerText.trim().length > 0 : selectedOption !== null;

  let status: ExamQuestionAnalysisStatus;
  if (qType === 'essay') {
    status = essayScore !== null && Number.isFinite(essayScore) ? 'graded' : 'ungraded';
  } else if (!selectedOption) {
    status = 'unanswered';
  } else if (correctAnswer && selectedOption === correctAnswer) {
    status = 'correct';
  } else {
    status = 'wrong';
  }

  return {
    question_id: question.id,
    question_number: question.question_number,
    question_type: qType,
    question_text: question.question_text || '',
    image_url: question.image_url || '',
    option_a: question.option_a || '',
    option_b: question.option_b || '',
    option_c: question.option_c || '',
    option_d: question.option_d || '',
    option_a_image: question.option_a_image || '',
    option_b_image: question.option_b_image || '',
    option_c_image: question.option_c_image || '',
    option_d_image: question.option_d_image || '',
    correct_answer: correctAnswer,
    essay_reference_answer: question.essay_reference_answer || '',
    score_weight: weight,
    selected_option: selectedOption,
    answer_text: answerText,
    essay_score: essayScore !== null && Number.isFinite(essayScore) ? essayScore : null,
    essay_feedback: essayFeedback,
    graded_at: gradedAt,
    is_answered: isAnswered,
    status,
  };
}
