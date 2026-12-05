import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildQuestionAnalysisItem,
  filterExamAnalysisRows,
  getAnalysisParticipantsForExam,
  getExamsForSubject,
  getRelevantClassesForExam,
  paginateList,
  resolveAnalysisScoreStatus,
} from './exam-analysis';
import { calculateExamScore } from './cbt-logic';
import { buildStudentAnalysisPdfDoc } from '../lib/export-utils';
import type {
  Exam,
  ExamResult,
  Participant,
  Question,
  StudentExamAnalysisData,
  Subject,
} from '../types/cbt';

const sampleSubjects: Subject[] = [
  {
    id: 10,
    subject_name: 'Matematika',
    teacher_name: 'Ibu Ani',
    code: 'MTK-06',
    kkm_score: 75,
    class_name: 'VI-A',
  },
  {
    id: 20,
    subject_name: 'Ilmu Pengetahuan Alam',
    teacher_name: 'Pak Budi',
    code: 'IPA-06',
    kkm_score: 70,
    class_name: 'VI-A',
  },
];

const sampleExams: Exam[] = [
  {
    id: 'exam-mtk-1',
    mata_pelajaran_id: 10,
    title: 'Sumatif Tengah Semester Matematika',
    subject_name: 'Matematika',
    class_name: 'VI-A, VI-B',
    duration_minutes: 60,
    exam_date: '2026-12-01',
    session_number: 1,
    is_active: true,
    randomize_questions: false,
    created_at: '2026-11-30T00:00:00Z',
  },
  {
    id: 'exam-mtk-legacy',
    mata_pelajaran_id: null,
    title: 'Tryout Matematika Lama',
    subject_name: 'Matematika',
    class_name: 'VI-A',
    duration_minutes: 45,
    exam_date: '2026-11-20',
    session_number: 2,
    is_active: false,
    randomize_questions: false,
    created_at: '2026-11-19T00:00:00Z',
  },
  {
    id: 'exam-ipa-1',
    mata_pelajaran_id: 20,
    title: 'Sumatif Tengah Semester IPA',
    subject_name: 'Ilmu Pengetahuan Alam',
    class_name: 'VI-A',
    duration_minutes: 60,
    exam_date: '2026-12-02',
    session_number: 1,
    is_active: true,
    randomize_questions: false,
    created_at: '2026-11-30T00:00:00Z',
  },
];

const sampleParticipants: Participant[] = [
  {
    id: 'p1',
    exam_number: '2026-001',
    nisn: '0123456789',
    full_name: 'Aisyah Putri',
    class_name: 'VI-A',
    birth_place: 'Majalengka',
    birth_date: '10/03/2014',
    is_active: true,
  },
  {
    id: 'p2',
    exam_number: '2026-002',
    nisn: '0123456790',
    full_name: 'Bagus Pratama',
    class_name: 'VI-B',
    birth_place: 'Majalengka',
    birth_date: '12/05/2014',
    is_active: true,
  },
  {
    id: 'p3',
    exam_number: '2026-003',
    nisn: '0123456791',
    full_name: 'Citra Lestari',
    class_name: 'VI-C',
    birth_place: 'Bandung',
    birth_date: '01/08/2014',
    is_active: true,
  },
];

const sampleResults: ExamResult[] = [
  {
    id: 'r1',
    exam_id: 'exam-mtk-1',
    participant_id: 'p1',
    session_id: 's1',
    total_questions: 5,
    total_correct: 3,
    total_wrong: 1,
    total_empty: 1,
    essay_total: 1,
    essay_graded: 1,
    essay_grading_status: 'graded',
    final_score: 85,
    passing_status: 'Lulus',
    integrity_status: 'Normal',
    violations_count: 0,
    completed_at: '2026-12-01T08:30:00Z',
  },
  {
    id: 'r2',
    exam_id: 'exam-mtk-1',
    participant_id: 'p2',
    session_id: 's2',
    total_questions: 5,
    total_correct: 2,
    total_wrong: 2,
    total_empty: 1,
    essay_total: 1,
    essay_graded: 0,
    essay_grading_status: 'pending',
    final_score: 40,
    passing_status: 'Belum Lulus',
    integrity_status: 'Normal',
    violations_count: 0,
    completed_at: '2026-12-01T08:40:00Z',
  },
  {
    id: 'r3',
    exam_id: 'exam-ipa-1',
    participant_id: 'p3',
    session_id: 's3',
    total_questions: 10,
    total_correct: 9,
    total_wrong: 1,
    total_empty: 0,
    essay_total: 0,
    essay_graded: 0,
    essay_grading_status: 'none',
    final_score: 90,
    passing_status: 'Lulus',
    integrity_status: 'Normal',
    violations_count: 0,
    completed_at: '2026-12-02T09:00:00Z',
  },
];

test('getExamsForSubject strictly returns exams for chosen subject only', () => {
  const mtkExams = getExamsForSubject(sampleExams, 10, sampleSubjects);
  assert.deepEqual(
    mtkExams.map((e) => e.id),
    ['exam-mtk-legacy', 'exam-mtk-1']
  );

  const ipaExams = getExamsForSubject(sampleExams, 20, sampleSubjects);
  assert.deepEqual(
    ipaExams.map((e) => e.id),
    ['exam-ipa-1']
  );

  assert.deepEqual(getExamsForSubject(sampleExams, null, sampleSubjects), []);
});

test('getAnalysisParticipantsForExam strictly isolates participants for selected exam', () => {
  const mtkRows = getAnalysisParticipantsForExam('exam-mtk-1', sampleResults, sampleParticipants);
  assert.equal(mtkRows.length, 2);
  assert.deepEqual(
    mtkRows.map((r) => r.full_name),
    ['Aisyah Putri', 'Bagus Pratama']
  );
  // Ensure participant p3 from IPA exam is never mixed into Matematika exam
  assert.equal(mtkRows.some((r) => r.participant_id === 'p3'), false);

  // Relevant classes only include VI-A and VI-B (not VI-C from IPA exam)
  assert.deepEqual(getRelevantClassesForExam(mtkRows), ['VI-A', 'VI-B']);
});

test('filterExamAnalysisRows & paginateList filter by class, search query, and slice cleanly', () => {
  const mtkRows = getAnalysisParticipantsForExam('exam-mtk-1', sampleResults, sampleParticipants);
  assert.equal(filterExamAnalysisRows(mtkRows, 'VI-B', '').length, 1);
  assert.equal(filterExamAnalysisRows(mtkRows, 'all', 'aisyah')[0]?.session_id, 's1');
  assert.equal(filterExamAnalysisRows(mtkRows, 'all', '0123456790')[0]?.session_id, 's2');

  const paged = paginateList(['a', 'b', 'c', 'd', 'e'], 2, 2);
  assert.deepEqual(paged.items, ['c', 'd']);
  assert.equal(paged.page, 2);
  assert.equal(paged.totalPages, 3);
  assert.equal(paged.totalItems, 5);
});

test('buildQuestionAnalysisItem builds correct PG and Essay statuses without mutating stored values', () => {
  const baseMcQuestion: Question = {
    id: 'q-pg',
    mata_pelajaran_id: 10,
    question_number: 1,
    question_type: 'multiple_choice',
    question_text: 'Berapa $2 + 3$?',
    image_url: '',
    option_a: '4',
    option_b: '5',
    option_c: '6',
    option_d: '7',
    option_a_image: '',
    option_b_image: '',
    option_c_image: '',
    option_d_image: '',
    correct_answer: 'B',
    score_weight: 2,
  };

  const correctItem = buildQuestionAnalysisItem(baseMcQuestion, { selected_option: 'B' });
  assert.equal(correctItem.status, 'correct');
  assert.equal(correctItem.selected_option, 'B');
  assert.equal(correctItem.correct_answer, 'B');

  const wrongItem = buildQuestionAnalysisItem(baseMcQuestion, { selected_option: 'C' });
  assert.equal(wrongItem.status, 'wrong');
  assert.equal(wrongItem.selected_option, 'C');

  const unansweredItem = buildQuestionAnalysisItem(baseMcQuestion, null);
  assert.equal(unansweredItem.status, 'unanswered');
  assert.equal(unansweredItem.selected_option, null);
  assert.equal(unansweredItem.is_answered, false);

  const essayQuestion: Question = {
    ...baseMcQuestion,
    id: 'q-essay',
    question_number: 2,
    question_type: 'essay',
    question_text: 'Jelaskan langkah menyelesaikan persamaan kuadrat.',
    correct_answer: null,
    essay_reference_answer: 'Gunakan pemfaktoran.',
    score_weight: 10,
  };

  const gradedEssay = buildQuestionAnalysisItem(essayQuestion, {
    answer_text: 'Dengan memfaktorkan kedua ruas menjadi (x-2)(x-3)=0.',
    essay_score: 8.5,
    essay_feedback: 'Langkah tepat, kurang himpunan penyelesaian.',
    graded_at: '2026-12-01T10:00:00Z',
  });
  assert.equal(gradedEssay.status, 'graded');
  assert.equal(gradedEssay.essay_score, 8.5);
  assert.equal(gradedEssay.essay_feedback, 'Langkah tepat, kurang himpunan penyelesaian.');

  const ungradedEssay = buildQuestionAnalysisItem(essayQuestion, {
    answer_text: 'Jawaban siswa belum dikoreksi',
    essay_score: null,
    essay_feedback: '',
    graded_at: null,
  });
  assert.equal(ungradedEssay.status, 'ungraded');
  assert.equal(ungradedEssay.essay_score, null);
});

test('buildStudentAnalysisPdfDoc generates multi-page A4 PDF for PG and long Essay items', async () => {
  const longParagraph =
    'Siswa menjelaskan proses fotosintesis secara terperinci mulai dari penyerapan air oleh akar, pengangkutan melalui pembuluh xilem, penangkapan energi cahaya oleh klorofil pada daun, hingga pembentukan glukosa dan pelepasan oksigen. '.repeat(
      12
    );

  const sampleItems = Array.from({ length: 8 }, (_, idx) => {
    const num = idx + 1;
    if (num <= 6) {
      return buildQuestionAnalysisItem(
        {
          id: `q-${num}`,
          mata_pelajaran_id: 10,
          question_number: num,
          question_type: 'multiple_choice',
          question_text: `Soal PG nomor ${num}: hitung nilai dari $\\frac{${num}}{2} + \\sqrt{9}$ secara cermat dan teliti. ${
            num === 1 ? longParagraph : ''
          }`,
          image_url: '',
          option_a: `Pilihan A untuk soal ${num}`,
          option_b: `Pilihan B untuk soal ${num}`,
          option_c: `Pilihan C untuk soal ${num}`,
          option_d: `Pilihan D untuk soal ${num}`,
          option_a_image: '',
          option_b_image: '',
          option_c_image: '',
          option_d_image: '',
          correct_answer: 'B',
          score_weight: 1,
        },
        num % 3 === 0 ? null : { selected_option: num % 2 === 0 ? 'B' : 'A' }
      );
    }

    return buildQuestionAnalysisItem(
      {
        id: `q-${num}`,
        mata_pelajaran_id: 10,
        question_number: num,
        question_type: 'essay',
        question_text: `Soal Esai nomor ${num}: uraikan langkah penyelesaian secara lengkap.`,
        image_url: '',
        option_a: '',
        option_b: '',
        option_c: '',
        option_d: '',
        option_a_image: '',
        option_b_image: '',
        option_c_image: '',
        option_d_image: '',
        correct_answer: null,
        essay_reference_answer: 'Rubrik guru',
        score_weight: 10,
      },
      num === 7
        ? {
            answer_text: longParagraph,
            essay_score: 9,
            essay_feedback: 'Sangat jelas dan sistematis.',
            graded_at: '2026-12-01T10:00:00Z',
          }
        : {
            answer_text: 'Belum sempat diselesaikan.',
            essay_score: null,
            essay_feedback: '',
            graded_at: null,
          }
    );
  });

  const payload: StudentExamAnalysisData = {
    session_id: 's1',
    institution: {
      id: 'inst-1',
      school_name: 'SDN Girimukti',
      logo_url: '',
      academic_year: '2026/2027',
      exam_event_name: 'Sumatif Akhir Semester',
      kkm_score: 75,
    },
    exam: {
      id: 'exam-mtk-1',
      mata_pelajaran_id: 10,
      title: 'Sumatif Tengah Semester Matematika',
      subject_name: 'Matematika',
      subject_code: 'MTK-06',
      class_name: 'VI-A, VI-B',
      exam_date: '2026-12-01',
      duration_minutes: 60,
      session_number: 1,
    },
    participant: sampleParticipants[0],
    result: {
      ...sampleResults[0],
      total_questions: 7, // intentionally triggers snapshot mismatch box test
    },
    kkm_score: 75,
    snapshot_info: {
      has_question_snapshot: false,
      stored_total_questions: 7,
      loaded_questions_count: 8,
      question_count_mismatch: true,
      missing_session_question_ids_count: 0,
    },
    items: sampleItems,
  };

  const doc = await buildStudentAnalysisPdfDoc(payload);
  assert.ok(doc.getNumberOfPages() >= 3, 'Expected multi-page PDF across long PG & Essay items');
  const pdfBytes = new Uint8Array(doc.output('arraybuffer'));
  assert.ok(pdfBytes.byteLength > 2000);
  const header = String.fromCharCode(...pdfBytes.slice(0, 5));
  assert.equal(header, '%PDF-');
});

test('resolveAnalysisScoreStatus handles all 4 grading conditions without swapping provisional and final', () => {
  // Common exam questions: 4 PG (weight 10 each = 40) + 2 Essay (weight 30 each = 60), total weight = 100
  const mixedQuestions: Question[] = [
    ...Array.from({ length: 4 }, (_, i) => ({
      id: `mc-${i + 1}`,
      mata_pelajaran_id: 10,
      question_number: i + 1,
      question_type: 'multiple_choice' as const,
      question_text: `PG ${i + 1}`,
      image_url: '',
      option_a: 'A',
      option_b: 'B',
      option_c: 'C',
      option_d: 'D',
      option_a_image: '',
      option_b_image: '',
      option_c_image: '',
      option_d_image: '',
      correct_answer: 'A' as const,
      score_weight: 10,
    })),
    {
      id: 'es-1',
      mata_pelajaran_id: 10,
      question_number: 5,
      question_type: 'essay' as const,
      question_text: 'Esai 1',
      image_url: '',
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      option_a_image: '',
      option_b_image: '',
      option_c_image: '',
      option_d_image: '',
      correct_answer: null,
      score_weight: 30,
    },
    {
      id: 'es-2',
      mata_pelajaran_id: 10,
      question_number: 6,
      question_type: 'essay' as const,
      question_text: 'Esai 2',
      image_url: '',
      option_a: '',
      option_b: '',
      option_c: '',
      option_d: '',
      option_a_image: '',
      option_b_image: '',
      option_c_image: '',
      option_d_image: '',
      correct_answer: null,
      score_weight: 30,
    },
  ];

  // Condition 1: All PG done (4/4 correct = 40), 0 essays graded
  const calcCond1 = calculateExamScore(
    mixedQuestions,
    {
      'mc-1': { selected_option: 'A' },
      'mc-2': { selected_option: 'A' },
      'mc-3': { selected_option: 'A' },
      'mc-4': { selected_option: 'A' },
      'es-1': { answer_text: 'Jawaban esai 1', essay_score: null },
      'es-2': { answer_text: 'Jawaban esai 2', essay_score: null },
    },
    75
  );
  assert.equal(calcCond1.final_score, 40);
  assert.equal(calcCond1.essay_grading_status, 'pending');
  const status1 = resolveAnalysisScoreStatus(calcCond1);
  assert.equal(status1.isProvisional, true);
  assert.equal(status1.scoreLabel, 'Nilai Sementara');
  assert.equal(status1.statusBadgeLabel, 'MENUNGGU KOREKSI ESAI');
  assert.equal(status1.essayGraded, 0);
  assert.equal(status1.essayUngraded, 2);

  // Condition 2: Partial essays graded (1 of 2 essays graded with 25/30 -> 40 + 25 = 65)
  const calcCond2 = calculateExamScore(
    mixedQuestions,
    {
      'mc-1': { selected_option: 'A' },
      'mc-2': { selected_option: 'A' },
      'mc-3': { selected_option: 'A' },
      'mc-4': { selected_option: 'A' },
      'es-1': { answer_text: 'Jawaban esai 1', essay_score: 25 },
      'es-2': { answer_text: 'Jawaban esai 2', essay_score: null },
    },
    75
  );
  assert.equal(calcCond2.final_score, 65);
  assert.equal(calcCond2.essay_grading_status, 'pending');
  const status2 = resolveAnalysisScoreStatus(calcCond2);
  assert.equal(status2.isProvisional, true);
  assert.equal(status2.scoreLabel, 'Nilai Sementara');
  assert.equal(status2.statusBadgeLabel, 'MENUNGGU KOREKSI ESAI');
  assert.equal(status2.essayGraded, 1);
  assert.equal(status2.essayUngraded, 1);

  // Condition 3: All essays graded (40 + 25 + 28 = 93 >= 75 Lulus)
  const calcCond3 = calculateExamScore(
    mixedQuestions,
    {
      'mc-1': { selected_option: 'A' },
      'mc-2': { selected_option: 'A' },
      'mc-3': { selected_option: 'A' },
      'mc-4': { selected_option: 'A' },
      'es-1': { answer_text: 'Jawaban esai 1', essay_score: 25 },
      'es-2': { answer_text: 'Jawaban esai 2', essay_score: 28 },
    },
    75
  );
  assert.equal(calcCond3.final_score, 93);
  assert.equal(calcCond3.essay_grading_status, 'graded');
  assert.equal(calcCond3.passing_status, 'Lulus');
  const status3 = resolveAnalysisScoreStatus(calcCond3);
  assert.equal(status3.isProvisional, false);
  assert.equal(status3.scoreLabel, 'Nilai Final');
  assert.equal(status3.statusBadgeLabel, 'NILAI FINAL');
  assert.equal(status3.essayGraded, 2);
  assert.equal(status3.essayUngraded, 0);

  // Condition 4: Exam without essay questions (PG only)
  const pgOnlyQuestions = mixedQuestions.slice(0, 4);
  const calcCond4 = calculateExamScore(
    pgOnlyQuestions,
    {
      'mc-1': { selected_option: 'A' },
      'mc-2': { selected_option: 'A' },
      'mc-3': { selected_option: 'A' },
      'mc-4': { selected_option: 'B' },
    },
    75
  );
  assert.equal(calcCond4.final_score, 75);
  assert.equal(calcCond4.essay_grading_status, 'none');
  const status4 = resolveAnalysisScoreStatus(calcCond4);
  assert.equal(status4.hasEssays, false);
  assert.equal(status4.isProvisional, false);
  assert.equal(status4.scoreLabel, 'Nilai Final');
  assert.equal(status4.statusBadgeLabel, 'NILAI FINAL');
  assert.equal(status4.essayGraded, 0);
  assert.equal(status4.essayUngraded, 0);

  // Legacy fallback: exam_results omits essay_total/essay_graded/essay_grading_status -> derived from items
  const legacyItems = [
    buildQuestionAnalysisItem(mixedQuestions[4], { answer_text: 'A', essay_score: 20 }),
    buildQuestionAnalysisItem(mixedQuestions[5], { answer_text: 'B', essay_score: null }),
  ];
  const legacyStatus = resolveAnalysisScoreStatus({ final_score: 60 }, legacyItems);
  assert.equal(legacyStatus.isProvisional, true);
  assert.equal(legacyStatus.essayTotal, 2);
  assert.equal(legacyStatus.essayGraded, 1);
  assert.equal(legacyStatus.essayUngraded, 1);
  assert.equal(legacyStatus.scoreLabel, 'Nilai Sementara');
});

test('buildStudentAnalysisPdfDoc consistently switches status text between provisional and final', async () => {
  const basePayload: StudentExamAnalysisData = {
    session_id: 's-status-check',
    institution: {
      id: 'inst-1',
      school_name: 'SDN Girimukti',
      logo_url: '',
      academic_year: '2026/2027',
      exam_event_name: 'Sumatif Akhir Semester',
      kkm_score: 75,
    },
    exam: {
      id: 'exam-mtk-1',
      mata_pelajaran_id: 10,
      title: 'Sumatif Matematika',
      subject_name: 'Matematika',
      subject_code: 'MTK-06',
      class_name: 'VI-A',
      exam_date: '2026-12-01',
      duration_minutes: 60,
      session_number: 1,
    },
    participant: sampleParticipants[0],
    result: {
      id: 'r-prov',
      exam_id: 'exam-mtk-1',
      participant_id: 'p1',
      session_id: 's-status-check',
      total_questions: 3,
      total_correct: 1,
      total_wrong: 0,
      total_empty: 0,
      essay_total: 2,
      essay_graded: 1,
      essay_grading_status: 'pending',
      final_score: 55,
      passing_status: 'Belum Lulus',
      integrity_status: 'Normal',
      violations_count: 0,
      completed_at: '2026-12-01T08:30:00Z',
    },
    kkm_score: 75,
    snapshot_info: {
      has_question_snapshot: false,
      stored_total_questions: 3,
      loaded_questions_count: 3,
      question_count_mismatch: false,
      missing_session_question_ids_count: 0,
    },
    items: [],
  };

  // Provisional PDF must include Nilai Sementara + MENUNGGU KOREKSI ESAI + graded/ungraded counts
  const provDoc = await buildStudentAnalysisPdfDoc(basePayload);
  const provText = new TextDecoder('latin1').decode(new Uint8Array(provDoc.output('arraybuffer')));
  assert.ok(provText.includes('Nilai Sementara \\(Skala 0-100\\)') || provText.includes('Nilai Sementara (Skala 0-100)'));
  assert.ok(provText.includes('MENUNGGU KOREKSI ESAI'));
  assert.ok(provText.includes('Sudah Dikoreksi: 1'));
  assert.ok(provText.includes('Belum Dikoreksi: 1'));

  // Finalized PDF after all essays graded must switch to Nilai Final and 0 ungraded
  const finalPayload: StudentExamAnalysisData = {
    ...basePayload,
    result: {
      ...basePayload.result,
      essay_graded: 2,
      essay_grading_status: 'graded',
      final_score: 90,
      passing_status: 'Lulus',
    },
  };
  const finalDoc = await buildStudentAnalysisPdfDoc(finalPayload);
  const finalText = new TextDecoder('latin1').decode(new Uint8Array(finalDoc.output('arraybuffer')));
  assert.ok(finalText.includes('Nilai Final \\(Skala 0-100\\)') || finalText.includes('Nilai Final (Skala 0-100)'));
  assert.ok(!finalText.includes('Nilai Sementara'));
  assert.ok(!finalText.includes('MENUNGGU KOREKSI ESAI'));
  assert.ok(finalText.includes('Sudah Dikoreksi: 2'));
  assert.ok(finalText.includes('Belum Dikoreksi: 0'));
});
