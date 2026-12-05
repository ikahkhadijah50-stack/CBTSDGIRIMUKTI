import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileDown,
  FileSearch,
  Info,
  Loader2,
  MinusCircle,
  Search,
  XCircle,
} from 'lucide-react';
import { fetchSessionAnalysis } from '../../lib/api';
import type { AdminOverviewData } from '../../lib/api';
import { exportStudentAnalysisPDF } from '../../lib/export-utils';
import { MathRenderer } from '../../components/cbt/MathRenderer';
import {
  filterExamAnalysisRows,
  getAnalysisParticipantsForExam,
  getExamsForSubject,
  getRelevantClassesForExam,
  paginateList,
  resolveAnalysisScoreStatus,
} from '../../utils/exam-analysis';
import type { OptionKey, StudentExamAnalysisData, Subject } from '../../types/cbt';

interface AdminExamAnalysisTabProps {
  data: AdminOverviewData;
  subjects: Subject[];
  onUnauthorized?: () => void;
}

const PAGE_SIZE = 15;

export const AdminExamAnalysisTab: React.FC<AdminExamAnalysisTabProps> = ({
  data,
  subjects,
  onUnauthorized,
}) => {
  const { exams, results, participants, institution } = data;

  const sortedSubjects = useMemo(
    () =>
      [...subjects].sort((a, b) => a.subject_name.localeCompare(b.subject_name, 'id')),
    [subjects]
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<number | null>(null);
  const [selectedExamId, setSelectedExamId] = useState<string>('');
  const [selectedClass, setSelectedClass] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [analysisData, setAnalysisData] = useState<StudentExamAnalysisData | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const examsForSubject = useMemo(
    () => getExamsForSubject(exams, selectedSubjectId, subjects),
    [exams, selectedSubjectId, subjects]
  );

  const selectedExam = useMemo(
    () => examsForSubject.find((e) => e.id === selectedExamId) || null,
    [examsForSubject, selectedExamId]
  );

  const examParticipantRows = useMemo(
    () => getAnalysisParticipantsForExam(selectedExamId, results, participants),
    [selectedExamId, results, participants]
  );

  const classOptions = useMemo(
    () => getRelevantClassesForExam(examParticipantRows),
    [examParticipantRows]
  );

  const filteredRows = useMemo(
    () => filterExamAnalysisRows(examParticipantRows, selectedClass, searchQuery),
    [examParticipantRows, selectedClass, searchQuery]
  );

  const paged = useMemo(
    () => paginateList(filteredRows, currentPage, PAGE_SIZE),
    [filteredRows, currentPage]
  );

  const examSummaryStats = useMemo(() => {
    if (!examParticipantRows.length) {
      return { total: 0, average: 0, passedCount: 0, pendingEssayCount: 0 };
    }
    const selectedSubject = subjects.find((s) => s.id === selectedSubjectId);
    const effectiveKkm = selectedSubject?.kkm_score ?? institution.kkm_score;
    let sum = 0;
    let passedCount = 0;
    let pendingEssayCount = 0;

    for (const row of examParticipantRows) {
      sum += row.final_score;
      if (row.is_provisional) {
        pendingEssayCount += 1;
      } else if (row.final_score >= effectiveKkm) {
        passedCount += 1;
      }
    }
    return {
      total: examParticipantRows.length,
      average: sum / examParticipantRows.length,
      passedCount,
      pendingEssayCount,
    };
  }, [examParticipantRows, subjects, selectedSubjectId, institution.kkm_score]);

  // Keep selections valid when parent overview data refreshes
  useEffect(() => {
    if (selectedSubjectId && !subjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(null);
      setSelectedExamId('');
      setSelectedClass('all');
      setCurrentPage(1);
    }
  }, [subjects, selectedSubjectId]);

  useEffect(() => {
    if (selectedExamId && !examsForSubject.some((e) => e.id === selectedExamId)) {
      setSelectedExamId('');
      setSelectedClass('all');
      setCurrentPage(1);
    }
  }, [examsForSubject, selectedExamId]);

  useEffect(() => {
    if (selectedClass !== 'all' && !classOptions.includes(selectedClass)) {
      setSelectedClass('all');
    }
  }, [classOptions, selectedClass]);

  const loadSessionDetail = async (sessionId: string) => {
    setSelectedSessionId(sessionId);
    setDetailLoading(true);
    setDetailError(null);
    setPdfError(null);
    try {
      const detail = await fetchSessionAnalysis(sessionId);
      setAnalysisData(detail);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal memuat detail analisis hasil ujian.';
      if (msg === 'UNAUTHORIZED') {
        onUnauthorized?.();
        return;
      }
      setAnalysisData(null);
      setDetailError(msg);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleBackToList = () => {
    setSelectedSessionId(null);
    setAnalysisData(null);
    setDetailError(null);
    setPdfError(null);
  };

  const handleDownloadPdf = async () => {
    if (!analysisData) return;
    setExportingPdf(true);
    setPdfError(null);
    try {
      await exportStudentAnalysisPDF(analysisData);
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : 'Gagal membuat dokumen PDF analisis hasil ujian.'
      );
    } finally {
      setExportingPdf(false);
    }
  };

  // ==================== DETAIL ANALISIS SISWA ====================
  if (selectedSessionId) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleBackToList}
            className="h-10 px-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar</span>
          </button>

          {analysisData && (
            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleDownloadPdf()}
              className="h-10 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
            >
              {exportingPdf ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4" />
              )}
              <span>{exportingPdf ? 'Menyiapkan PDF...' : 'Download PDF'}</span>
            </button>
          )}
        </div>

        {pdfError && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/30 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800 dark:text-rose-200"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{pdfError}</span>
          </div>
        )}

        {detailLoading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 flex flex-col items-center justify-center gap-3 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-600 dark:text-indigo-400" />
            <span>Memuat analisis jawaban peserta...</span>
          </div>
        ) : detailError || !analysisData ? (
          <div
            role="alert"
            className="bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-500/30 rounded-2xl p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3 text-rose-700 dark:text-rose-300">
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="text-sm font-bold">Gagal Memuat Analisis Hasil Ujian</h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {detailError || 'Data detail analisis tidak ditemukan.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadSessionDetail(selectedSessionId)}
              className="h-9 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-xs font-semibold text-white cursor-pointer shrink-0"
            >
              Coba Lagi
            </button>
          </div>
        ) : (
          (() => {
            const {
              institution: detailInstitution,
              participant,
              exam,
              result,
              kkm_score,
              snapshot_info,
              items,
            } = analysisData;
            const scoreStatus = resolveAnalysisScoreStatus(result, items);
            const passed = !scoreStatus.isProvisional && scoreStatus.finalScore >= kkm_score;
            const completedFormatted = result.completed_at
              ? new Date(result.completed_at).toLocaleString('id-ID')
              : '-';

            return (
              <div className="space-y-6">
                {/* Historical Snapshot Notice */}
                {(snapshot_info.question_count_mismatch ||
                  snapshot_info.missing_session_question_ids_count > 0) && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 px-4 py-3 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5 leading-relaxed">
                      <p className="font-semibold">Perbedaan Data Bank Soal Historis Terdeteksi</p>
                      <p>
                        Skor dan jumlah benar/salah tetap mengacu pada hasil tersimpan saat ujian
                        diselesaikan ({snapshot_info.stored_total_questions} soal), sedangkan bank
                        soal aktif saat ini berisi {snapshot_info.loaded_questions_count} soal
                        {snapshot_info.missing_session_question_ids_count > 0
                          ? ` (${snapshot_info.missing_session_question_ids_count} soal dari sesi ujian sudah tidak ada di bank soal)`
                          : ''}
                        . Data tersimpan tidak diubah.
                      </p>
                    </div>
                  </div>
                )}

                {/* Provisional Essay Grading Notice */}
                {scoreStatus.isProvisional && (
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 px-4 py-3 flex items-start gap-3 text-xs text-amber-900 dark:text-amber-200">
                    <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-1 leading-relaxed">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">MENUNGGU KOREKSI ESAI</span>
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/50 font-semibold">
                          Nilai Sementara
                        </span>
                      </div>
                      <p>
                        Nilai yang ditampilkan saat ini merupakan <strong>Nilai Sementara</strong>{' '}
                        berdasarkan soal Pilihan Ganda dan esai yang telah dikoreksi. Soal esai yang
                        belum dikoreksi tidak dianggap nilai 0 final — <strong>Nilai Final</strong>{' '}
                        dan status kelulusan KKM akan diperbarui otomatis setelah seluruh esai
                        dikoreksi.
                      </p>
                      <p className="font-semibold">
                        Progres Koreksi Esai: {scoreStatus.essayGraded} sudah dikoreksi ·{' '}
                        {scoreStatus.essayUngraded} belum dikoreksi (dari {scoreStatus.essayTotal}{' '}
                        soal esai).
                      </p>
                    </div>
                  </div>
                )}

                {/* Bagian Identitas */}
                <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/30">
                    <div className="flex items-center gap-3 min-w-0">
                      {detailInstitution.logo_url && (
                        <img
                          src={detailInstitution.logo_url}
                          alt={`Logo ${detailInstitution.school_name}`}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-lg object-contain bg-white border border-slate-200 p-1 shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <h1 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-50 truncate">
                          Detail Analisis Hasil Ujian Siswa
                        </h1>
                        <p className="text-xs text-slate-600 dark:text-slate-400 truncate">
                          {detailInstitution.school_name} · {detailInstitution.exam_event_name} (
                          {detailInstitution.academic_year})
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {scoreStatus.isProvisional ? (
                        <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 inline-flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          MENUNGGU KOREKSI ESAI
                        </span>
                      ) : (
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 ${
                            passed
                              ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300'
                              : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                          }`}
                        >
                          {passed ? (
                            <Award className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          {passed
                            ? 'Nilai Final · Tuntas (Lulus KKM)'
                            : 'Nilai Final · Belum Tuntas (Di Bawah KKM)'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                    <div className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 block">Nama Sekolah</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        {detailInstitution.school_name}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 block">Nama Siswa</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        {participant.full_name}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 block">
                        NISN / Nomor Peserta
                      </span>
                      <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 block">
                        {participant.nisn ? `${participant.nisn}` : '-'} · {participant.exam_number}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 block">Kelas</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        {participant.class_name || '-'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 block">
                        Mata Pelajaran
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        {exam.subject_code
                          ? `${exam.subject_name} (${exam.subject_code})`
                          : exam.subject_name}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 block">Nama Ujian</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        {exam.title}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 block">Tanggal Ujian</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        {exam.exam_date || '-'}
                      </span>
                    </div>
                    <div className="space-y-1">
                      <span className="text-slate-500 dark:text-slate-400 block">Waktu Selesai</span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 block">
                        {completedFormatted}
                      </span>
                    </div>
                  </div>
                </section>

                {/* Bagian Ringkasan */}
                <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {scoreStatus.scoreLabel}
                    </span>
                    <p
                      className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                        scoreStatus.isProvisional
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-indigo-700 dark:text-indigo-400'
                      }`}
                    >
                      {scoreStatus.finalScore.toFixed(2)}
                    </p>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 block">
                      {scoreStatus.isProvisional
                        ? 'MENUNGGU KOREKSI ESAI'
                        : `KKM: ${kkm_score}`}
                    </span>
                  </div>

                  <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      Jumlah Soal
                    </span>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-1">
                      {result.total_questions}
                    </p>
                    {scoreStatus.hasEssays && (
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 block leading-snug mt-0.5">
                        Esai: {scoreStatus.essayGraded} sudah · {scoreStatus.essayUngraded} belum
                        dikoreksi (total {scoreStatus.essayTotal})
                      </span>
                    )}
                  </div>

                  <div className="bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-4">
                    <span className="text-xs font-medium text-emerald-800 dark:text-emerald-300">
                      Jumlah Benar
                    </span>
                    <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                      {result.total_correct}
                    </p>
                  </div>

                  <div className="bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/70 rounded-xl p-4">
                    <span className="text-xs font-medium text-rose-800 dark:text-rose-300">
                      Jumlah Salah
                    </span>
                    <p className="text-2xl font-bold font-mono tabular-nums text-rose-700 dark:text-rose-400 mt-1">
                      {result.total_wrong}
                    </p>
                  </div>

                  <div className="bg-slate-100/80 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-xl p-4 col-span-2 sm:col-span-1">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      Tidak Dijawab
                    </span>
                    <p className="text-2xl font-bold font-mono tabular-nums text-slate-700 dark:text-slate-200 mt-1">
                      {result.total_empty}
                    </p>
                  </div>
                </section>

                {/* Bagian Analisis Soal */}
                <section className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-bold text-slate-900 dark:text-slate-50">
                        Analisis Seluruh Butir Soal ({items.length} Soal)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Menampilkan seluruh soal ujian beserta jawaban peserta, kunci jawaban, dan
                        koreksi esai.
                      </p>
                    </div>
                  </div>

                  {!snapshot_info.has_question_snapshot && items.length > 0 && (
                    <div className="rounded-xl bg-slate-100/80 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-400">
                      <Info className="w-3.5 h-3.5 shrink-0 text-slate-500" />
                      <span>
                        Rincian teks soal dan kunci ditampilkan berdasarkan bank soal ujian saat
                        ini; skor serta jumlah benar/salah diambil langsung dari rekaman hasil ujian
                        tersimpan.
                      </span>
                    </div>
                  )}

                  {items.length === 0 ? (
                    <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center text-sm text-slate-500 dark:text-slate-400">
                      Tidak ada butir soal yang tersedia di bank soal untuk ujian ini.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {items.map((item) => {
                        const isEssay = item.question_type === 'essay';

                        let cardBorderClass =
                          'border-slate-200 dark:border-slate-800';
                        let headerBgClass =
                          'bg-slate-50/90 dark:bg-slate-800/40';

                        if (!isEssay) {
                          if (item.status === 'correct') {
                            cardBorderClass = 'border-emerald-200 dark:border-emerald-800/70';
                            headerBgClass = 'bg-emerald-50/70 dark:bg-emerald-950/30';
                          } else if (item.status === 'wrong') {
                            cardBorderClass = 'border-rose-200 dark:border-rose-800/70';
                            headerBgClass = 'bg-rose-50/70 dark:bg-rose-950/30';
                          } else {
                            cardBorderClass = 'border-slate-300 dark:border-slate-700';
                            headerBgClass = 'bg-slate-100/80 dark:bg-slate-800/60';
                          }
                        } else if (item.status === 'graded') {
                          cardBorderClass = 'border-emerald-200 dark:border-emerald-800/70';
                          headerBgClass = 'bg-emerald-50/60 dark:bg-emerald-950/25';
                        }

                        const options: {
                          key: OptionKey;
                          text: string;
                          image: string;
                        }[] = [
                          { key: 'A', text: item.option_a, image: item.option_a_image },
                          { key: 'B', text: item.option_b, image: item.option_b_image },
                          { key: 'C', text: item.option_c, image: item.option_c_image },
                          { key: 'D', text: item.option_d, image: item.option_d_image },
                        ];

                        return (
                          <article
                            key={item.question_id}
                            className={`bg-white dark:bg-slate-900 border ${cardBorderClass} rounded-2xl overflow-hidden`}
                          >
                            {/* Card Header */}
                            <div
                              className={`px-4 py-3 ${headerBgClass} border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2`}
                            >
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-slate-900 dark:text-slate-50">
                                  Soal No. {item.question_number}
                                </span>
                                <span className="text-slate-300 dark:text-slate-700">·</span>
                                <span className="text-slate-600 dark:text-slate-300 font-medium">
                                  {isEssay ? 'Soal Esai / Uraian' : 'Pilihan Ganda'}
                                </span>
                                <span className="text-slate-300 dark:text-slate-700">·</span>
                                <span className="font-mono text-slate-600 dark:text-slate-300">
                                  {isEssay
                                    ? `Nilai Maksimal: ${item.score_weight}`
                                    : `Bobot: ${item.score_weight}`}
                                </span>
                              </div>

                              {/* Visual Status Badge */}
                              {isEssay ? (
                                item.essay_score !== null ? (
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 inline-flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    NILAI: {item.essay_score} / {item.score_weight}
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5" />
                                    BELUM DIKOREKSI
                                  </span>
                                )
                              ) : item.status === 'correct' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 inline-flex items-center gap-1">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  BENAR
                                </span>
                              ) : item.status === 'wrong' ? (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300 inline-flex items-center gap-1">
                                  <XCircle className="w-3.5 h-3.5" />
                                  SALAH
                                </span>
                              ) : (
                                <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200 inline-flex items-center gap-1">
                                  <MinusCircle className="w-3.5 h-3.5" />
                                  TIDAK DIJAWAB
                                </span>
                              )}
                            </div>

                            {/* Card Body */}
                            <div className="p-4 sm:p-5 space-y-4">
                              <div className="space-y-2">
                                <div className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed">
                                  {item.question_text ? (
                                    <MathRenderer text={item.question_text} />
                                  ) : (
                                    <span className="italic text-slate-400">
                                      (Soal bergambar)
                                    </span>
                                  )}
                                </div>
                                {item.image_url && (
                                  <img
                                    src={item.image_url}
                                    alt={`Gambar soal nomor ${item.question_number}`}
                                    referrerPolicy="no-referrer"
                                    className="max-h-56 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1.5 object-contain"
                                  />
                                )}
                              </div>

                              {isEssay ? (
                                <div className="space-y-3">
                                  {/* Jawaban asli siswa (plain text render, XSS-safe) */}
                                  <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 block">
                                      Jawaban Asli Siswa
                                    </span>
                                    {item.answer_text.trim() ? (
                                      <div className="text-sm text-slate-900 dark:text-slate-100 leading-relaxed whitespace-pre-wrap break-words">
                                        {item.answer_text}
                                      </div>
                                    ) : (
                                      <p className="text-xs italic text-slate-400 dark:text-slate-500">
                                        Peserta tidak mengisi jawaban pada soal ini.
                                      </p>
                                    )}
                                  </div>

                                  {/* Nilai, Maksimal, Status, Catatan Guru */}
                                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900 px-3.5 py-2.5">
                                      <span className="text-slate-500 dark:text-slate-400 block">
                                        Nilai Diberikan
                                      </span>
                                      <span
                                        className={`font-mono font-bold text-sm mt-0.5 block ${
                                          item.essay_score !== null
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-slate-500 dark:text-slate-400'
                                        }`}
                                      >
                                        {item.essay_score !== null
                                          ? item.essay_score
                                          : 'BELUM DIKOREKSI'}
                                      </span>
                                    </div>
                                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900 px-3.5 py-2.5">
                                      <span className="text-slate-500 dark:text-slate-400 block">
                                        Nilai Maksimal
                                      </span>
                                      <span className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100 mt-0.5 block">
                                        {item.score_weight}
                                      </span>
                                    </div>
                                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900 px-3.5 py-2.5">
                                      <span className="text-slate-500 dark:text-slate-400 block">
                                        Status Koreksi
                                      </span>
                                      <span
                                        className={`font-semibold text-sm mt-0.5 block ${
                                          item.essay_score !== null
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : 'text-amber-600 dark:text-amber-400'
                                        }`}
                                      >
                                        {item.essay_score !== null
                                          ? 'Sudah Dikoreksi'
                                          : 'BELUM DIKOREKSI'}
                                      </span>
                                    </div>
                                  </div>

                                  {item.essay_feedback.trim() && (
                                    <div className="rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/70 px-3.5 py-2.5 space-y-1">
                                      <span className="text-[11px] font-semibold text-indigo-800 dark:text-indigo-300 block">
                                        Catatan Koreksi Guru
                                      </span>
                                      <p className="text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap break-words leading-relaxed">
                                        {item.essay_feedback}
                                      </p>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div className="space-y-3">
                                  <div className="space-y-2">
                                    {options.map((opt) => {
                                      const isSelected = item.selected_option === opt.key;
                                      const isCorrectKey = item.correct_answer === opt.key;

                                      let rowStyle =
                                        'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950/40 text-slate-800 dark:text-slate-200';
                                      let keyBadgeStyle =
                                        'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700';

                                      if (isSelected && isCorrectKey) {
                                        rowStyle =
                                          'border-emerald-400 dark:border-emerald-600 bg-emerald-50/90 dark:bg-emerald-950/35 text-emerald-950 dark:text-emerald-100';
                                        keyBadgeStyle =
                                          'bg-emerald-600 text-white border-emerald-600';
                                      } else if (isSelected && !isCorrectKey) {
                                        rowStyle =
                                          'border-rose-400 dark:border-rose-600 bg-rose-50/90 dark:bg-rose-950/35 text-rose-950 dark:text-rose-100';
                                        keyBadgeStyle =
                                          'bg-rose-600 text-white border-rose-600';
                                      } else if (isCorrectKey) {
                                        rowStyle =
                                          'border-emerald-300 dark:border-emerald-700 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-950 dark:text-emerald-100';
                                        keyBadgeStyle =
                                          'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700';
                                      }

                                      return (
                                        <div
                                          key={opt.key}
                                          className={`rounded-xl border px-3.5 py-2.5 flex items-start justify-between gap-3 ${rowStyle}`}
                                        >
                                          <div className="flex items-start gap-3 min-w-0">
                                            <span
                                              className={`w-6 h-6 rounded-lg border text-xs font-mono font-bold flex items-center justify-center shrink-0 mt-0.5 ${keyBadgeStyle}`}
                                            >
                                              {opt.key}
                                            </span>
                                            <div className="min-w-0 space-y-1.5 text-sm">
                                              {opt.text ? (
                                                <MathRenderer text={opt.text} />
                                              ) : opt.image ? (
                                                <span className="text-xs italic text-slate-500">
                                                  (Gambar pilihan {opt.key})
                                                </span>
                                              ) : (
                                                <span className="text-xs italic text-slate-400">
                                                  -
                                                </span>
                                              )}
                                              {opt.image && (
                                                <img
                                                  src={opt.image}
                                                  alt={`Gambar pilihan ${opt.key} soal nomor ${item.question_number}`}
                                                  referrerPolicy="no-referrer"
                                                  className="max-h-36 rounded-lg border border-slate-200 dark:border-slate-700 bg-white p-1 object-contain"
                                                />
                                              )}
                                            </div>
                                          </div>

                                          <div className="flex flex-wrap items-center justify-end gap-1.5 shrink-0">
                                            {isSelected && (
                                              <span
                                                className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                                  isCorrectKey
                                                    ? 'bg-emerald-600 text-white'
                                                    : 'bg-rose-600 text-white'
                                                }`}
                                              >
                                                Dipilih Siswa
                                              </span>
                                            )}
                                            {isCorrectKey && (
                                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-500/25 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700">
                                                Kunci Jawaban
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>

                                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1 pt-1 text-xs text-slate-600 dark:text-slate-400">
                                    <span>
                                      Jawaban Siswa:{' '}
                                      <strong className="font-mono text-slate-900 dark:text-slate-100">
                                        {item.selected_option || 'Tidak Dijawab'}
                                      </strong>
                                    </span>
                                    <span>
                                      Kunci Jawaban:{' '}
                                      <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                                        {item.correct_answer || '-'}
                                      </strong>
                                    </span>
                                  </div>
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            );
          })()
        )}
      </div>
    );
  }

  // ==================== HALAMAN DAFTAR HASIL UJIAN ====================
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-50 tracking-tight">
          Analisis Hasil Ujian
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Pilih mata pelajaran dan ujian untuk meninjau rincian jawaban setiap siswa per butir soal
          serta mengunduh laporan PDF individual.
        </p>
      </div>

      {/* Filter Card */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3.5">
          {/* Filter 1: Mata Pelajaran */}
          <div className="space-y-1.5">
            <label
              htmlFor="analysis-filter-subject"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              1. Mata Pelajaran
            </label>
            <select
              id="analysis-filter-subject"
              value={selectedSubjectId ?? ''}
              onChange={(e) => {
                const val = e.target.value ? Number(e.target.value) : null;
                setSelectedSubjectId(val);
                setSelectedExamId('');
                setSelectedClass('all');
                setSearchQuery('');
                setCurrentPage(1);
              }}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
            >
              <option value="">-- Pilih Mata Pelajaran --</option>
              {sortedSubjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.code ? `${subject.subject_name} (${subject.code})` : subject.subject_name}
                </option>
              ))}
            </select>
          </div>

          {/* Filter 2: Ujian (terikat Mata Pelajaran) */}
          <div className="space-y-1.5">
            <label
              htmlFor="analysis-filter-exam"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              2. Ujian
            </label>
            <select
              id="analysis-filter-exam"
              disabled={!selectedSubjectId || examsForSubject.length === 0}
              value={selectedExamId}
              onChange={(e) => {
                setSelectedExamId(e.target.value);
                setSelectedClass('all');
                setSearchQuery('');
                setCurrentPage(1);
              }}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50"
            >
              <option value="">
                {!selectedSubjectId
                  ? 'Pilih mata pelajaran dahulu'
                  : examsForSubject.length === 0
                  ? 'Belum ada ujian untuk mapel ini'
                  : '-- Pilih Ujian --'}
              </option>
              {examsForSubject.map((exam) => (
                <option key={exam.id} value={exam.id}>
                  {exam.title} ({exam.exam_date} · Kelas {exam.class_name || 'Semua'})
                </option>
              ))}
            </select>
          </div>

          {/* Filter 3: Kelas (opsional, relevan peserta ujian) */}
          <div className="space-y-1.5">
            <label
              htmlFor="analysis-filter-class"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              3. Kelas (Opsional)
            </label>
            <select
              id="analysis-filter-class"
              disabled={!selectedExamId || classOptions.length === 0}
              value={selectedClass}
              onChange={(e) => {
                setSelectedClass(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full h-10 px-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50"
            >
              <option value="all">Semua Kelas Peserta</option>
              {classOptions.map((cls) => (
                <option key={cls} value={cls}>
                  {cls}
                </option>
              ))}
            </select>
          </div>

          {/* Pencarian Nama Siswa */}
          <div className="space-y-1.5">
            <label
              htmlFor="analysis-search-student"
              className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              Cari Siswa
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="analysis-search-student"
                type="search"
                disabled={!selectedExamId}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Nama, No. Peserta, atau NISN..."
                className="w-full h-10 pl-9 pr-3 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-50"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Empty prompt if no exam selected yet */}
      {!selectedExamId ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-700 rounded-2xl p-10 text-center space-y-2.5">
          <div className="w-11 h-11 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mx-auto">
            <BookOpen className="w-5 h-5" />
          </div>
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Pilih Mata Pelajaran dan Ujian
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            Silakan pilih Mata Pelajaran terlebih dahulu, lalu pilih Ujian yang ingin dianalisis
            untuk menampilkan daftar siswa beserta rincian benar, salah, dan tidak dijawab.
          </p>
        </div>
      ) : (
        <>
          {/* Summary Strip for Selected Exam */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Peserta Ujian Ini
              </span>
              <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-50 mt-1">
                {examSummaryStats.total}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Rata-rata Nilai
              </span>
              <p className="text-2xl font-bold font-mono tabular-nums text-indigo-700 dark:text-indigo-400 mt-1">
                {examSummaryStats.average.toFixed(1)}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Tuntas KKM
              </span>
              <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400 mt-1">
                {examSummaryStats.passedCount}
              </p>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {examSummaryStats.pendingEssayCount > 0
                  ? 'MENUNGGU KOREKSI ESAI'
                  : 'Tanggal Ujian'}
              </span>
              <p
                className={`font-bold font-mono tabular-nums mt-1 ${
                  examSummaryStats.pendingEssayCount > 0
                    ? 'text-2xl text-amber-600 dark:text-amber-400'
                    : 'text-base text-slate-900 dark:text-slate-100 pt-1'
                }`}
              >
                {examSummaryStats.pendingEssayCount > 0
                  ? examSummaryStats.pendingEssayCount
                  : selectedExam?.exam_date || '-'}
              </p>
            </div>
          </div>

          {/* Participants Result Table */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-800/30">
              <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                Daftar Hasil Ujian — {selectedExam?.title}
              </div>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                Menampilkan {paged.items.length} dari {paged.totalItems} siswa
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/80 dark:bg-slate-800/40">
                    <th className="py-3 px-4">Nomor</th>
                    <th className="py-3 px-4">Nama Siswa</th>
                    <th className="py-3 px-4">Kelas</th>
                    <th className="py-3 px-4 text-right">Nilai &amp; Status</th>
                    <th className="py-3 px-4 text-right">Jumlah Benar</th>
                    <th className="py-3 px-4 text-right">Jumlah Salah</th>
                    <th className="py-3 px-4 text-right">Tidak Dijawab</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {paged.items.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-12 text-center text-sm text-slate-500 dark:text-slate-400"
                      >
                        {examParticipantRows.length === 0
                          ? 'Belum ada siswa yang memiliki data keikutsertaan selesai pada ujian ini.'
                          : 'Tidak ada siswa yang sesuai dengan filter kelas atau pencarian.'}
                      </td>
                    </tr>
                  ) : (
                    paged.items.map((row, index) => {
                      const rowNumber = (paged.page - 1) * PAGE_SIZE + index + 1;
                      return (
                        <tr
                          key={row.session_id}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                        >
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                              {rowNumber}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                              {row.exam_number}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {row.full_name}
                            </div>
                            {row.nisn && (
                              <div className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                                NISN: {row.nisn}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {row.class_name}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="flex flex-col items-end gap-0.5">
                              <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                                {row.final_score.toFixed(2)}
                              </span>
                              {row.is_provisional ? (
                                <>
                                  <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/20 px-1.5 py-0.5 rounded">
                                    MENUNGGU KOREKSI ESAI
                                  </span>
                                  <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                    Nilai Sementara · Esai: {row.essay_graded} sudah ·{' '}
                                    {row.essay_ungraded} belum
                                  </span>
                                </>
                              ) : (
                                <>
                                  <span className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                                    Nilai Final
                                  </span>
                                  {row.essay_total > 0 && (
                                    <span className="text-[10px] text-slate-500 dark:text-slate-400">
                                      Esai: {row.essay_graded} sudah · 0 belum
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            {row.total_correct}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-rose-700 dark:text-rose-400">
                            {row.total_wrong}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-600 dark:text-slate-400">
                            {row.total_empty}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => void loadSessionDetail(row.session_id)}
                              className="h-8 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                              <FileSearch className="w-3.5 h-3.5" />
                              <span>Lihat Analisis</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            {paged.totalPages > 1 && (
              <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="text-slate-500 dark:text-slate-400">
                  Halaman <strong className="font-mono">{paged.page}</strong> dari{' '}
                  <strong className="font-mono">{paged.totalPages}</strong>
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={paged.page <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Sebelumnya</span>
                  </button>
                  <button
                    type="button"
                    disabled={paged.page >= paged.totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(paged.totalPages, p + 1))}
                    className="h-8 px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>Berikutnya</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
