import React, { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  HelpCircle,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  CalendarCheck,
} from 'lucide-react';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { NabaLogo } from '../../components/common/NabaLogo';
import { ExaminationAttemptBootstrap, startExamination, saveExaminationAnswer, submitExaminationAttempt, recordProctorEvent } from '../../services/assessmentClient';
import { useToast } from '../../components/ui/toast';
import { ProctoringClient } from '../../services/proctoringClient';

interface StudentExamAttemptPageProps {
  locale: Locale;
}

export const StudentExamAttemptPage: React.FC<StudentExamAttemptPageProps> = ({ locale }) => {
  const { examId } = useParams<{ examId: string }>();
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const ArrowIcon = isAr ? ArrowLeft : ArrowRight;
  const [attempt, setAttempt] = useState<ExaminationAttemptBootstrap | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [answers, setAnswers] = useState<Record<string, Record<string, unknown>>>({});
  const [remaining, setRemaining] = useState(0);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [hardwareReady, setHardwareReady] = useState(false);
  const [hardwareChecking, setHardwareChecking] = useState(false);
  const [liveMediaStatus, setLiveMediaStatus] = useState<'disconnected' | 'connected' | 'reconnecting'>('disconnected');
  const attemptRef = useRef<ExaminationAttemptBootstrap | null>(null);
  const attemptStartStartedRef = useRef(false);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const proctoringClientRef = useRef<ProctoringClient | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const autoSubmitStarted = useRef(false);

  useEffect(() => {
    attemptRef.current = attempt;
  }, [attempt]);

  useEffect(() => {
    if (!hardwareReady || !videoRef.current || !mediaStreamRef.current) return;
    videoRef.current.srcObject = mediaStreamRef.current;
    void videoRef.current.play().catch(() => undefined);
  }, [hardwareReady]);

  useEffect(() => {
    if (!examId || !consentAccepted || !hardwareReady || attemptStartStartedRef.current) return;
    attemptStartStartedRef.current = true;
    startExamination(examId, { camera: hardwareReady, microphone: hardwareReady, network: navigator.onLine })
      .then((data) => {
        setAttempt(data);
        setRemaining(data.remainingSeconds);
        autoSubmitStarted.current = false;
        setAnswers(Object.fromEntries(
          (data.savedAnswers || []).map((saved) => [saved.questionId, saved.answerPayload]),
        ));
      })
      .catch((error: unknown) => {
        toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر بدء جلسة الاختبار.' : 'Unable to start the examination session.'));
      })
      .finally(() => setLoading(false));
  }, [examId, isAr, toast, consentAccepted, hardwareReady]);

  useEffect(() => {
    if (!attempt) return;
    const timer = window.setInterval(() => {
      setRemaining((value) => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt]);

  useEffect(() => {
    if (!attempt || remaining !== 0 || submitting || autoSubmitStarted.current) return;
    autoSubmitStarted.current = true;
    setSubmitting(true);
    submitExaminationAttempt(attempt.attemptId)
      .then(() => toast.success(isAr ? 'انتهى الوقت وتم تقديم الاختبار من الخادم.' : 'Time expired; the examination was submitted by the server.'))
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تقديم الاختبار عند انتهاء الوقت.' : 'Unable to submit at time expiry.')))
      .finally(() => setSubmitting(false));
  }, [attempt, remaining, submitting, isAr, toast]);

  useEffect(() => {
    if (!attempt) return;
    const onVisibility = () => {
      recordProctorEvent(
        attempt.attemptId,
        document.hidden ? 'visibility_hidden' : 'visibility_visible',
        document.hidden ? 'warning' : 'info',
      ).catch(() => undefined);
    };
    const onFullscreen = () => {
      recordProctorEvent(
        attempt.attemptId,
        document.fullscreenElement ? 'fullscreen_entered' : 'fullscreen_exited',
        document.fullscreenElement ? 'info' : 'warning',
      ).catch(() => undefined);
    };
    const onOnline = () => recordProctorEvent(attempt.attemptId, 'connection_online', 'info').catch(() => undefined);
    const onOffline = () => recordProctorEvent(attempt.attemptId, 'connection_offline', 'critical').catch(() => undefined);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('fullscreenchange', onFullscreen);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('fullscreenchange', onFullscreen);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [attempt]);

  const saveAnswer = async (questionId: string, payload: Record<string, unknown>) => {
    if (!attempt) return;
    setAnswers((current) => ({ ...current, [questionId]: payload }));
    let lastError: unknown;
    for (let attemptNumber = 0; attemptNumber < 3; attemptNumber += 1) {
      try {
        await saveExaminationAnswer(attempt.attemptId, questionId, payload);
        return;
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => window.setTimeout(resolve, 500 * (attemptNumber + 1)));
      }
    }
    throw lastError instanceof Error ? lastError : new Error(isAr ? 'تعذر حفظ الإجابة.' : 'Unable to save the answer.');
  };

  const submit = async () => {
    if (!attempt) return;
    setSubmitting(true);
    try {
      const result = await submitExaminationAttempt(attempt.attemptId);
      toast.success(isAr ? 'تم تقديم الاختبار بنجاح.' : 'Examination submitted successfully.');
      setAttempt((current) => current ? { ...current, remainingSeconds: 0 } : current);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تقديم الاختبار.' : 'Unable to submit the examination.'));
    } finally {
      setSubmitting(false);
    }
  };

  useEffect(() => {
    if (!attempt || !hardwareReady || !mediaStreamRef.current) return;
    const client = new ProctoringClient(
      (message) => {
        const payload = message.payload as RTCSessionDescriptionInit | RTCIceCandidateInit | undefined;
        if (message.type === 'peer_joined' && message.role === 'proctor') {
          void createStudentOffer();
        }
        if (message.type === 'signal' && message.fromRole === 'proctor' && payload) {
          const pc = peerConnectionRef.current;
          if (!pc) return;
          if ('sdp' in payload) {
            void pc.setRemoteDescription(payload as RTCSessionDescriptionInit).then(() => {
              if ((payload as RTCSessionDescriptionInit).type === 'offer') {
                void pc.createAnswer().then((answer) => pc.setLocalDescription(answer).then(() => {
                  client.send({ type: 'signal', attemptId: attempt.attemptId, payload: answer });
                }));
              }
            });
          } else {
            void pc.addIceCandidate(payload as RTCIceCandidateInit).catch(() => undefined);
          }
        }
      },
      (connected) => setLiveMediaStatus(connected ? 'connected' : 'reconnecting'),
    );
    proctoringClientRef.current = client;
    client.connect(attempt.attemptId);

    const createStudentOffer = async () => {
      const pc = peerConnectionRef.current;
      if (!pc) return;
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      client.send({ type: 'signal', attemptId: attempt.attemptId, payload: offer });
    };

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });
    void client.getIceServers().then((iceServers) => pc.setConfiguration({ iceServers }));
    peerConnectionRef.current = pc;
    mediaStreamRef.current.getTracks().forEach((track) => pc.addTrack(track, mediaStreamRef.current as MediaStream));
    pc.onicecandidate = (event) => {
      if (event.candidate) client.send({ type: 'signal', attemptId: attempt.attemptId, payload: event.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') {
        setLiveMediaStatus('connected');
        client.send({ type: 'status', attemptId: attempt.attemptId, media: { transport: 'connected' } });
      } else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        setLiveMediaStatus('reconnecting');
        client.send({ type: 'status', attemptId: attempt.attemptId, media: { transport: pc.connectionState } });
      }
    };

    return () => {
      pc.close();
      peerConnectionRef.current = null;
      client.disconnect();
      proctoringClientRef.current = null;
    };
  }, [attempt, hardwareReady]);

  useEffect(() => () => {
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const runHardwareCheck = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      toast.error(isAr ? 'المتصفح لا يدعم فحص الأجهزة.' : 'This browser does not support device checks.');
      return;
    }
    setHardwareChecking(true);
    try {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      const ready = stream.getVideoTracks().some((track) => track.readyState === 'live')
        && stream.getAudioTracks().some((track) => track.readyState === 'live')
        && navigator.onLine;
      mediaStreamRef.current = ready ? stream : null;
      if (ready && videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      } else {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (ready) {
        stream.getTracks().forEach((track) => {
          track.addEventListener('ended', () => {
            setHardwareReady(false);
            setLiveMediaStatus('disconnected');
            if (attemptRef.current) recordProctorEvent(attemptRef.current.attemptId, 'media_permission_revoked', 'critical', { track: track.kind }).catch(() => undefined);
          }, { once: true });
        });
      }
      setHardwareReady(ready);
      if (!ready) toast.error(isAr ? 'تعذر التحقق من الكاميرا أو الميكروفون أو الشبكة.' : 'Camera, microphone, or network verification failed.');
    } catch {
      setHardwareReady(false);
      toast.error(isAr ? 'يرجى السماح للكاميرا والميكروفون ثم إعادة المحاولة.' : 'Allow camera and microphone access, then retry.');
    } finally {
      setHardwareChecking(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F9FC] text-[#102033] flex flex-col font-sans select-none">
      {/* Secure Exam Topbar Shell */}
      <header className="bg-[#061E38] text-white border-b border-[#082B50] px-4 md:px-6 py-3 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <NabaLogo variant="light" size="sm" showSubtitle={false} />
            <div className="hidden sm:block border-s border-white/20 ps-3">
              <span className="text-xs font-bold text-white block">
                {isAr ? 'جلسة الاختبار الأكاديمي' : 'Academic Examination Session'}
              </span>
              <span className="text-[10px] text-[#D6A53A] font-mono">
                {examId || 'EXAM-SESSION'}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-white/80">
              <ShieldCheck size={14} className="text-[#D6A53A]" />
              <span className="text-[11px] font-bold">
                {isAr ? 'بوابة الاختبارات الإلكترونية' : 'Digital Examination Portal'}
              </span>
            </div>
            {attempt && (
              <span className={`text-[10px] font-bold ${liveMediaStatus === 'connected' ? 'text-emerald-300' : 'text-amber-300'}`}>
                {liveMediaStatus === 'connected'
                  ? (isAr ? 'البث متصل' : 'Media connected')
                  : liveMediaStatus === 'reconnecting'
                    ? (isAr ? 'إعادة اتصال البث' : 'Media reconnecting')
                    : (isAr ? 'البث غير متصل' : 'Media disconnected')}
              </span>
            )}

            <Link
              to={`/${locale}/student/exams`}
              className="px-3.5 py-1.5 bg-white/10 hover:bg-white/20 text-white rounded-lg text-xs font-semibold transition-all cursor-pointer"
            >
              <span>{isAr ? 'العودة للاختبارات' : 'Back to Exams'}</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Examination Workspace Shell */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 md:p-8">
        {!consentAccepted || !hardwareReady ? (
          <div className="mx-auto max-w-xl space-y-4 rounded-2xl border border-[#DCE3EB] bg-white p-6 text-center">
            <ShieldCheck size={28} className="mx-auto text-[#082B50]" />
            <h2 className="text-sm font-bold text-[#102033]">{isAr ? 'الموافقة وفحص الأجهزة' : 'Consent and Hardware Check'}</h2>
            <p className="text-xs leading-relaxed text-[#607086]">{isAr ? 'يتم اختبار الكاميرا والميكروفون والشبكة فعليًا. لا تُعدّ الهوية مفعّلة تلقائيًا.' : 'Camera, microphone, and network are checked directly. Identity is never automatically verified.'}</p>
            <button type="button" onClick={runHardwareCheck} disabled={hardwareChecking} className="w-full rounded-lg border border-[#DCE3EB] px-4 py-2 text-xs font-bold text-[#082B50]">
              {hardwareChecking ? (isAr ? 'جاري الفحص…' : 'Checking…') : (hardwareReady ? (isAr ? 'تم فحص الأجهزة' : 'Hardware Ready') : (isAr ? 'فحص الكاميرا والميكروفون' : 'Check Camera and Microphone'))}
            </button>
            {hardwareReady && (
              <div className="overflow-hidden rounded-xl bg-[#061E38]">
                <video ref={videoRef} autoPlay muted playsInline className="h-56 w-full object-cover" />
              </div>
            )}
            <label className="flex items-start gap-2 text-start text-xs text-[#102033]">
              <input type="checkbox" checked={consentAccepted} onChange={(event) => setConsentAccepted(event.target.checked)} />
              <span>{isAr ? 'أوافق صراحةً على تسجيل أحداث المراقبة وفق سياسة الخصوصية المعتمدة.' : 'I explicitly consent to examination monitoring events under the approved privacy policy.'}</span>
            </label>
            {consentAccepted && hardwareReady && <p className="text-[11px] font-bold text-emerald-700">{isAr ? 'جاهز لبدء الجلسة من الخادم.' : 'Ready to start the server-authoritative session.'}</p>}
          </div>
        ) : loading ? (
          <div className="w-full bg-white rounded-2xl border border-[#DCE3EB] p-10 text-center text-xs text-[#607086]">
            {isAr ? 'جاري بدء جلسة الاختبار من الخادم…' : 'Starting the server-authoritative examination session…'}
          </div>
        ) : attempt ? (
          <div className="space-y-4">
            <div className="sticky top-20 z-40 flex items-center justify-between rounded-xl bg-[#082B50] px-5 py-3 text-white">
              <span className="text-xs font-bold">{isAr ? 'الوقت المتبقي' : 'Time remaining'}</span>
              <span className="font-mono text-sm text-[#D6A53A]">{Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}</span>
            </div>
            {attempt.questions.map((question) => (
              <section key={question.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-5 md:p-6">
                <div className="mb-4 flex items-start justify-between gap-4">
                  <h2 className="text-sm font-bold text-[#102033]">{question.questionNumber}. {isAr ? question.textAr : question.textEn}</h2>
                  <span className="shrink-0 rounded bg-[#EFF3F8] px-2 py-1 text-[10px] font-bold text-[#082B50]">{question.points} {isAr ? 'درجة' : 'pts'}</span>
                </div>
                {question.questionType === 'multiple_choice' && (
                  <div className="space-y-2">
                    {(isAr ? question.optionsAr : question.optionsEn)?.map((option, index) => (
                      <label key={option} className="flex cursor-pointer items-center gap-3 rounded-lg border border-[#DCE3EB] p-3 text-xs">
                        <input
                          type="radio"
                          name={question.id}
                          checked={(answers[question.id]?.selectedIndex as number | undefined) === index}
                          onChange={() => saveAnswer(question.id, { selectedIndex: index })}
                        />
                        {option}
                      </label>
                    ))}
                  </div>
                )}
                {question.questionType === 'true_false' && (
                  <div className="flex gap-2">
                    {[true, false].map((value) => (
                      <button
                        key={String(value)}
                        type="button"
                        onClick={() => saveAnswer(question.id, { value })}
                        className="rounded-lg border border-[#DCE3EB] px-4 py-2 text-xs font-bold"
                      >
                        {value ? (isAr ? 'صحيح' : 'True') : (isAr ? 'خطأ' : 'False')}
                      </button>
                    ))}
                  </div>
                )}
                {question.questionType === 'short_answer' && (
                  <textarea
                    className="min-h-24 w-full rounded-lg border border-[#DCE3EB] p-3 text-xs"
                    value={(answers[question.id]?.text as string) || ''}
                    onChange={(event) => setAnswers((current) => ({ ...current, [question.id]: { text: event.target.value } }))}
                    onBlur={() => {
                      const payload = answers[question.id];
                      if (payload) saveAnswer(question.id, payload).catch(() => undefined);
                    }}
                  />
                )}
              </section>
            ))}
            <button type="button" onClick={submit} disabled={submitting} className="w-full rounded-xl bg-[#082B50] px-5 py-3 text-xs font-bold text-white disabled:opacity-60">
              {submitting ? (isAr ? 'جاري التقديم…' : 'Submitting…') : (isAr ? 'تقديم الاختبار' : 'Submit Examination')}
            </button>
          </div>
        ) : (
        <div className="w-full bg-white rounded-2xl border border-[#DCE3EB] p-10 md:p-16 text-center shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-[#EFF3F8] text-[#082B50] flex items-center justify-center mx-auto mb-4 border border-[#DCE3EB]">
            <HelpCircle size={32} className="text-[#082B50]" />
          </div>
          {/* Exact required messaging */}
          <h2 className="text-lg md:text-xl font-bold text-[#102033] mb-2">
            {isAr ? 'لا تتوفر بيانات الاختبار حاليًا.' : 'Exam data is currently unavailable.'}
          </h2>

          <p className="text-xs text-[#607086] max-w-md mx-auto mb-6 leading-relaxed">
            {isAr
              ? 'لم يتم تحميل نماذج الأسئلة من الخادم الأكاديمي أو لم تبدأ الجلسة المجدولة للاختبار بعد.'
              : 'Examination question items could not be loaded from the academic backend or the scheduled session has not commenced.'}
          </p>

          <div className="flex flex-wrap items-center justify-center gap-3">
            <Link
              to={`/${locale}/student/exams`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#082B50] hover:bg-[#061E38] text-white text-xs font-bold transition-colors shadow-xs"
            >
              <span>{isAr ? 'العودة إلى جدول الاختبارات' : 'Return to Exam Schedule'}</span>
              <ArrowIcon size={14} />
            </Link>

            <Link
              to={`/${locale}/student/dashboard`}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-white hover:bg-[#EFF3F8] border border-[#DCE3EB] text-[#082B50] text-xs font-semibold transition-colors"
            >
              <CalendarCheck size={14} />
              <span>{isAr ? 'لوحة التحكم الرئيسية' : 'Student Dashboard'}</span>
            </Link>
          </div>
        </div>
        )}
      </main>
    </div>
  );
};
