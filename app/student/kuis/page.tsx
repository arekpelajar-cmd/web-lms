import Link from 'next/link'
import { redirect } from 'next/navigation'
import { requireRole } from '@/lib/auth'
import { createClient } from '@/lib/supabase/server'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Clock, HelpCircle, CheckCircle2, ChevronRight, Lock, AlertTriangle, FileQuestion } from 'lucide-react'
import { formatDateTimeWib } from '@/lib/assignment-utils'

const QUIZ_PURPOSE_PRIORITY: Record<string, number> = {
  pre_test: 0,
  practice: 1,
  post_test: 2,
}

function compareQuizPriorityAndDueDate(
  a: { purpose?: string | null; due_at?: string | null; order_index?: number },
  b: { purpose?: string | null; due_at?: string | null; order_index?: number },
) {
  const priorityA = QUIZ_PURPOSE_PRIORITY[a.purpose ?? 'practice'] ?? 1
  const priorityB = QUIZ_PURPOSE_PRIORITY[b.purpose ?? 'practice'] ?? 1
  if (priorityA !== priorityB) return priorityA - priorityB

  const dueA = a.due_at ? new Date(a.due_at).getTime() : Number.POSITIVE_INFINITY
  const dueB = b.due_at ? new Date(b.due_at).getTime() : Number.POSITIVE_INFINITY
  const safeDueA = Number.isNaN(dueA) ? Number.POSITIVE_INFINITY : dueA
  const safeDueB = Number.isNaN(dueB) ? Number.POSITIVE_INFINITY : dueB
  if (safeDueA !== safeDueB) return safeDueA - safeDueB

  return (a.order_index ?? 0) - (b.order_index ?? 0)
}

export default async function StudentClassQuizzesPage() {
  const profile = await requireRole('student')
  const supabase = await createClient()

  // 1. Ambil pendaftaran kelas siswa
  const { data: enrollment } = await supabase
    .from('enrollments')
    .select('class_id, classes:class_id (name)')
    .eq('student_id', profile.id)
    .maybeSingle()

  if (!enrollment) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold tracking-tight">Kuis & Penilaian Kelas</h1>
        <p className="text-sm text-muted-foreground">Anda belum terdaftar di kelas manapun.</p>
      </div>
    )
  }

  const classId = enrollment.class_id
  const className = (enrollment.classes as any)?.name ?? 'Kelas'

  // 2. Ambil seluruh kuis di kelas ini (baik chapter maupun assessment)
  const [
    { data: quizzes },
    { data: myAttempts },
    { data: myProgress },
  ] = await Promise.all([
    supabase
      .from('quizzes')
      .select(`
        id,
        module_id,
        purpose,
        class_id,
        subject_id,
        type,
        title,
        description,
        passing_score,
        open_at,
        due_at,
        close_at,
        allow_late,
        max_attempts,
        order_index,
        subjects:subject_id (id, name),
        modules:module_id (
          id,
          title,
          subjects:subject_id (name)
        ),
        questions (id)
      `)
      .or(`class_id.eq.${classId},module_id.not.is.null`)
      .order('created_at', { ascending: false }),
    supabase
      .from('quiz_attempts')
      .select('id, quiz_id, score, passed, attempted_at, is_late, status')
      .eq('student_id', profile.id),
    supabase
      .from('student_progress')
      .select('quiz_id, highest_score, is_passed')
      .eq('student_id', profile.id),
  ])

  const now = new Date()

  // Petakan attempts per kuis
  const attemptsMap = new Map<string, any[]>()
  ;(myAttempts ?? []).forEach((att: any) => {
    const list = attemptsMap.get(att.quiz_id) || []
    list.push(att)
    attemptsMap.set(att.quiz_id, list)
  })

  // Petakan progress per kuis (untuk kuis bab)
  const progressMap = new Map<string, any>()
  ;(myProgress ?? []).forEach((p: any) => {
    progressMap.set(p.quiz_id, p)
  })

  // Proses setiap kuis
  const processedQuizzes = (quizzes ?? []).map((qz: any) => {
    const isAssessment = qz.type === 'assessment'
    const subjectName =
      qz.subjects?.name || qz.modules?.subjects?.name || 'Mata Pelajaran'
    const atts = attemptsMap.get(qz.id) || []
    const attemptsCount = atts.length
    const highestScore = atts.length > 0 ? Math.max(...atts.map((a: any) => Number(a.score))) : null
    const isPassed = atts.some((a: any) => Boolean(a.passed))
    const maxAtt = isAssessment ? qz.max_attempts || 1 : null

    let status: 'belum_dibuka' | 'terbuka' | 'ditutup' | 'sudah_dikerjakan' = 'terbuka'
    let statusLabel = 'Terbuka'
    let canTake = true

    if (isAssessment) {
      if (attemptsCount >= (maxAtt || 1) || isPassed) {
        status = 'sudah_dikerjakan'
        statusLabel = 'Sudah Dikerjakan'
        canTake = false
      } else if (qz.open_at && now < new Date(qz.open_at)) {
        status = 'belum_dibuka'
        statusLabel = 'Belum Dibuka'
        canTake = false
      } else if (
        (qz.close_at && now > new Date(qz.close_at)) ||
        (!qz.allow_late && qz.due_at && now > new Date(qz.due_at))
      ) {
        status = 'ditutup'
        statusLabel = 'Ditutup'
        canTake = false
      }
    } else {
      // Kuis Bab
      const p = progressMap.get(qz.id)
      if (p?.is_passed) {
        status = 'sudah_dikerjakan'
        statusLabel = 'Lulus ✓'
      } else if (attemptsCount > 0) {
        status = 'terbuka'
        statusLabel = 'Perlu Remedial'
      } else {
        status = 'terbuka'
        statusLabel = 'Siap Dikerjakan'
      }
    }

    return {
      ...qz,
      isAssessment,
      subjectName,
      attemptsCount,
      highestScore,
      isPassed,
      maxAtt,
      status,
      statusLabel,
      canTake,
    }
  })

  const assessmentQuizzes = processedQuizzes
    .filter((q) => q.isAssessment)
    .sort(compareQuizPriorityAndDueDate)
  const chapterQuizzes = processedQuizzes
    .filter((q) => !q.isAssessment)
    .sort(compareQuizPriorityAndDueDate)

  const learningProgressByModule = new Map<
    string,
    {
      moduleTitle: string
      preTestExists: boolean
      preTestScore: number | null
      preTestAttemptedAt: string | null
      postTestExists: boolean
      postTestScore: number | null
      postTestAttemptedAt: string | null
    }
  >()
  for (const quiz of quizzes ?? []) {
    if (
      !quiz.module_id ||
      (quiz.purpose !== 'pre_test' && quiz.purpose !== 'post_test')
    ) {
      continue
    }

    const moduleTitle =
      processedQuizzes.find((entry: any) => entry.module_id === quiz.module_id)
        ?.modules?.title ?? 'Modul'
    const progress = learningProgressByModule.get(quiz.module_id) ?? {
      moduleTitle,
      preTestExists: false,
      preTestScore: null,
      preTestAttemptedAt: null,
      postTestExists: false,
      postTestScore: null,
      postTestAttemptedAt: null,
    }
    const quizAttempts = (myAttempts ?? [])
      .filter(
        (attempt: any) =>
          attempt.quiz_id === quiz.id && attempt.status === 'submitted',
      )
      .sort(
        (a: any, b: any) =>
          new Date(b.attempted_at).getTime() -
          new Date(a.attempted_at).getTime(),
      )
    const latestAttempt = quizAttempts[0]
    const latestScore = latestAttempt ? Number(latestAttempt.score) : null

    if (quiz.purpose === 'pre_test') {
      progress.preTestExists = true
      const attemptedAt = latestAttempt?.attempted_at ?? null
      if (
        latestScore !== null &&
        attemptedAt !== null &&
        (!progress.preTestAttemptedAt ||
          new Date(attemptedAt).getTime() >
            new Date(progress.preTestAttemptedAt).getTime())
      ) {
        progress.preTestScore = latestScore
        progress.preTestAttemptedAt = attemptedAt
      }
    } else {
      progress.postTestExists = true
      const attemptedAt = latestAttempt?.attempted_at ?? null
      if (
        latestScore !== null &&
        attemptedAt !== null &&
        (!progress.postTestAttemptedAt ||
          new Date(attemptedAt).getTime() >
            new Date(progress.postTestAttemptedAt).getTime())
      ) {
        progress.postTestScore = latestScore
        progress.postTestAttemptedAt = attemptedAt
      }
    }

    learningProgressByModule.set(quiz.module_id, progress)
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Kuis & Penilaian Kelas</h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Daftar evaluasi kuis penilaian ujian dan kuis bab pembelajaran di Kelas {className}.
        </p>
      </div>

      {learningProgressByModule.size > 0 && (
        <Card>
          <CardHeader className="space-y-2">
            <CardTitle>Perkembangan Belajar (Pre-Test vs Post-Test)</CardTitle>
            <CardDescription>
              Perbandingan skor pada skala 0–100 untuk setiap bab.
            </CardDescription>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1 text-xs text-muted-foreground">
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-sky-500/80 dark:bg-sky-400/80" />
                Pre-Test
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-sm bg-primary" />
                Post-Test
              </span>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {[...learningProgressByModule.entries()].map(([moduleId, progress]) => {
              const improvement =
                progress.preTestScore !== null && progress.postTestScore !== null
                  ? Number((progress.postTestScore - progress.preTestScore).toFixed(2))
                  : null
              const improvementClass =
                improvement === null
                  ? 'bg-muted text-muted-foreground'
                  : improvement > 0
                    ? 'bg-emerald-500/15 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300'
                    : improvement < 0
                      ? 'bg-amber-500/15 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300'
                      : 'bg-muted text-muted-foreground'
              const improvementLabel =
                improvement === null
                  ? 'Menunggu kedua tes selesai'
                  : `${improvement > 0 ? '+' : ''}${improvement} poin`
              const scoreRows = [
                {
                  label: 'Pre-Test',
                  score: progress.preTestScore,
                  exists: progress.preTestExists,
                  barClass: 'bg-sky-500/80 dark:bg-sky-400/80',
                  placeholderClass: 'border-sky-500/50 bg-sky-500/[0.04] dark:border-sky-400/50 dark:bg-sky-400/[0.04]',
                },
                {
                  label: 'Post-Test',
                  score: progress.postTestScore,
                  exists: progress.postTestExists,
                  barClass: 'bg-primary',
                  placeholderClass: 'border-primary/50 bg-primary/[0.04]',
                },
              ]

              return (
                <section key={moduleId} className="space-y-4 rounded-lg border p-3 sm:p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">{progress.moduleTitle}</h3>
                    <Badge className={improvementClass}>{improvementLabel}</Badge>
                  </div>

                  <div className="grid grid-cols-[4.75rem_minmax(0,1fr)_5.5rem] items-end gap-2 text-[10px] text-muted-foreground">
                    <span />
                    <div className="flex justify-between">
                      <span>0%</span>
                      <span>25%</span>
                      <span>50%</span>
                      <span>75%</span>
                      <span>100%</span>
                    </div>
                    <span />
                  </div>

                  <div className="space-y-2.5">
                    {scoreRows.map((row) => (
                      <div
                        key={row.label}
                        className="grid grid-cols-[4.75rem_minmax(0,1fr)_5.5rem] items-center gap-2"
                      >
                        <span className="text-[11px] font-medium text-muted-foreground">
                          {row.label}
                        </span>
                        <div
                          role="img"
                          aria-label={
                            row.score !== null
                              ? `${row.label}: ${row.score}%`
                              : `${row.label}: ${row.exists ? 'Belum dikerjakan' : 'Belum tersedia'}`
                          }
                          className="relative h-7 overflow-hidden border-x border-border/60 bg-muted/20"
                        >
                          <div className="absolute inset-0 z-10 grid grid-cols-4 divide-x divide-dashed divide-border/60">
                            <span />
                            <span />
                            <span />
                            <span />
                          </div>
                          {row.score !== null ? (
                            <div
                              className={`absolute left-0 top-1/2 z-0 h-3 -translate-y-1/2 rounded-r-sm ${row.barClass}`}
                              style={{
                                width: `${Math.min(100, Math.max(0, row.score))}%`,
                              }}
                            />
                          ) : (
                            <div
                              className={`absolute left-0 top-1/2 z-0 h-3 w-1/3 -translate-y-1/2 rounded-sm border border-dashed ${row.placeholderClass}`}
                            />
                          )}
                        </div>
                        <span className="text-right text-[10px] leading-tight text-muted-foreground">
                          {row.score !== null
                            ? `${row.score}%`
                            : row.exists
                              ? 'Belum dikerjakan'
                              : 'Belum tersedia'}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )
            })}
          </CardContent>
        </Card>
      )}

      {/* Bagian 1: Kuis Penilaian (Ujian / Evaluasi Terjadwal) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2 text-foreground">
            <Clock className="h-4 w-4 text-primary" />
            Kuis Penilaian (Ujian & Jadwal Evaluasi)
          </h2>
          <span className="text-xs text-muted-foreground">{assessmentQuizzes.length} Kuis</span>
        </div>

        {assessmentQuizzes.length === 0 ? (
          <Card className="border-dashed p-6 text-center text-xs text-muted-foreground">
            Belum ada kuis penilaian terjadwal di kelas ini.
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {assessmentQuizzes.map((qz) => {
              const statusBadgeVariant =
                qz.status === 'sudah_dikerjakan'
                  ? 'secondary'
                  : qz.status === 'ditutup'
                  ? 'destructive'
                  : qz.status === 'belum_dibuka'
                  ? 'outline'
                  : 'default'

              const statusBadgeClass =
                qz.status === 'sudah_dikerjakan'
                  ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30'
                  : qz.status === 'belum_dibuka'
                  ? 'border-amber-500/30 text-amber-700 bg-amber-500/15 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/30'
                  : qz.status === 'terbuka'
                  ? qz.purpose === 'pre_test'
                    ? 'bg-sky-500/15 text-sky-700 border-sky-500/30 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30'
                    : qz.purpose === 'post_test'
                    ? 'bg-teal-500/15 text-teal-700 border-teal-500/30 dark:bg-teal-400/15 dark:text-teal-300 dark:border-teal-400/30'
                    : 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30'
                  : ''

              return (
                <Card
                  key={qz.id}
                  className={`overflow-hidden transition-all flex flex-col justify-between ${
                    qz.status === 'terbuka'
                      ? 'border-primary/40 shadow-sm'
                      : qz.status === 'belum_dibuka'
                      ? 'opacity-85 border-amber-500/30 bg-amber-500/[0.02]'
                      : qz.status === 'ditutup'
                      ? 'opacity-70 bg-muted/20'
                      : 'border-emerald-500/30'
                  }`}
                >
                  <CardHeader className="p-4 pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-primary/10 text-primary uppercase tracking-wider">
                        {qz.subjectName}
                      </span>
                      <Badge variant={statusBadgeVariant} className={`text-[10px] ${statusBadgeClass}`}>
                        {qz.statusLabel}
                      </Badge>
                    </div>
                    <CardTitle className="text-base font-semibold mt-1">{qz.title}</CardTitle>
                    {qz.purpose === 'pre_test' && (
                      <Badge variant="outline" className="mt-1 w-fit bg-sky-500/15 border-sky-500/30 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30">
                        Pre-test pra-kelas
                      </Badge>
                    )}
                    {qz.purpose === 'post_test' && (
                      <Badge variant="outline" className="mt-1 w-fit bg-teal-500/15 border-teal-500/30 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300 dark:border-teal-400/30">
                        Post-test pasca-kelas
                      </Badge>
                    )}
                    {qz.description && (
                      <CardDescription className="text-xs line-clamp-2">{qz.description}</CardDescription>
                    )}
                  </CardHeader>

                  <CardContent className="p-4 pt-2 space-y-3">
                    <div className="text-xs text-muted-foreground space-y-1 rounded-lg bg-muted/30 p-2.5">
                      {qz.open_at && (
                        <p className="flex items-center justify-between">
                          <span>Waktu Dibuka:</span>
                          <span className="font-medium text-foreground">{formatDateTimeWib(qz.open_at)}</span>
                        </p>
                      )}
                      {qz.due_at && (
                        <p className="flex items-center justify-between">
                          <span>Tenggat Waktu:</span>
                          <span className="font-medium text-foreground">{formatDateTimeWib(qz.due_at)}</span>
                        </p>
                      )}
                      {qz.close_at && (
                        <p className="flex items-center justify-between">
                          <span>Batas Akhir:</span>
                          <span className="font-medium text-foreground">{formatDateTimeWib(qz.close_at)}</span>
                        </p>
                      )}
                      <p className="flex items-center justify-between pt-1 border-t border-border/40">
                        <span>KKM & Percobaan:</span>
                        <span className="font-medium text-foreground">
                          KKM: {qz.passing_score}% • Batas: {qz.attemptsCount}/{qz.maxAtt || 1}x
                        </span>
                      </p>
                      {qz.highestScore !== null && (
                        <div className="flex items-center justify-between pt-1">
                          <span>Nilai Terbaik:</span>
                          <Badge className="bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30">
                            {qz.highestScore}% {qz.isPassed ? '(Lulus ✓)' : ''}
                          </Badge>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end pt-1">
                      {qz.canTake ? (
                        <Link href={`/student/kuis/${qz.id}`} className="w-full">
                          <Button className="w-full gap-1.5 text-xs h-8">
                            Mulai Kuis <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      ) : qz.status === 'sudah_dikerjakan' ? (
                        <Link href={`/student/kuis/${qz.id}`} className="w-full">
                          <Button variant="outline" className="w-full gap-1.5 text-xs h-8">
                            Lihat Nilai & Hasil <ChevronRight className="h-3.5 w-3.5" />
                          </Button>
                        </Link>
                      ) : qz.status === 'belum_dibuka' ? (
                        <Button disabled variant="outline" className="w-full text-xs h-8 opacity-60">
                          Kuis Belum Dibuka
                        </Button>
                      ) : (
                        <Button disabled variant="ghost" className="w-full text-xs h-8 opacity-60">
                          Kuis Telah Ditutup
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>
        )}
      </div>

      {/* Bagian 2: Kuis Bab Modul */}
      <div className="space-y-3 pt-4 border-t">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2 text-foreground">
            <FileQuestion className="h-4 w-4 text-primary" />
            Kuis Bab (Prasyarat Materi Modul)
          </h2>
          <span className="text-xs text-muted-foreground">{chapterQuizzes.length} Kuis</span>
        </div>

        {chapterQuizzes.length === 0 ? (
          <Card className="border-dashed p-6 text-center text-xs text-muted-foreground">
            Belum ada kuis bab di modul pembelajaran.
          </Card>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {chapterQuizzes.map((qz) => (
              <Card key={qz.id} className="overflow-hidden flex flex-col justify-between">
                <CardHeader className="p-4 pb-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-primary/10 text-primary uppercase tracking-wider">
                      {qz.subjectName}
                    </span>
                    <Badge variant={qz.isPassed ? 'secondary' : 'outline'} className="text-[10px]">
                      {qz.statusLabel}
                    </Badge>
                  </div>
                  <CardTitle className="text-base font-semibold mt-1">{qz.title}</CardTitle>
                  {qz.purpose === 'pre_test' && (
                    <Badge variant="outline" className="mt-1 w-fit bg-sky-500/15 border-sky-500/30 text-sky-700 dark:bg-sky-400/15 dark:text-sky-300 dark:border-sky-400/30">
                      Pre-test pra-kelas
                    </Badge>
                  )}
                  {qz.purpose === 'post_test' && (
                    <Badge variant="outline" className="mt-1 w-fit bg-teal-500/15 border-teal-500/30 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300 dark:border-teal-400/30">
                      Post-test pasca-kelas
                    </Badge>
                  )}
                  <CardDescription className="text-xs">
                    Modul: {qz.modules?.title ?? 'Modul Bab'} • KKM: {qz.passing_score}%
                  </CardDescription>
                </CardHeader>

                <CardContent className="p-4 pt-2 space-y-2.5">
                  {qz.due_at && (
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300 flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      Disarankan selesai sebelum {formatDateTimeWib(qz.due_at)}
                    </p>
                  )}
                  {qz.highestScore !== null && (
                    <Badge className="w-fit bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/30">
                      Nilai Tertinggi: {qz.highestScore}%
                    </Badge>
                  )}

                  <div className="flex justify-end pt-1">
                    <Link href={`/student/kuis/${qz.id}`} className="w-full">
                      <Button variant="outline" className="w-full gap-1.5 text-xs h-8">
                        {qz.isPassed ? 'Lihat / Remedial' : 'Kerjakan Kuis'}{' '}
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
