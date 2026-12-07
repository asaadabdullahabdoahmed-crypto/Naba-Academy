import React, { useEffect, useRef, useState } from 'react';
import { ShieldAlert, RefreshCw } from 'lucide-react';
import { PortalPage } from '../../components/scaffold/PortalPage';
import { Locale, useTranslation } from '../../i18n/dictionaries';
import { useToast } from '../../components/ui/toast';
import { getProctorEvents, reviewProctorEvent } from '../../services/assessmentClient';
import { ProctoringClient } from '../../services/proctoringClient';

export const InstructorProctorMonitoringPage: React.FC<{ locale: Locale }> = ({ locale }) => {
  const { isAr } = useTranslation();
  const { toast } = useToast();
  const [examId, setExamId] = useState('');
  const [events, setEvents] = useState<Array<{
    id: string;
    attemptId: string;
    eventType: string;
    severity: 'info' | 'warning' | 'critical';
    details: Record<string, unknown> | null;
    reviewStatus: 'pending' | 'reviewed' | 'dismissed';
    occurredAt: string;
  }>>([]);
  const [connectionStatus, setConnectionStatus] = useState<'disconnected' | 'connected' | 'reconnecting'>('disconnected');
  const [activeAttemptId, setActiveAttemptId] = useState('');
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const proctorClientRef = useRef<ProctoringClient | null>(null);

  useEffect(() => () => {
    peerConnectionRef.current?.close();
    proctorClientRef.current?.disconnect();
  }, []);

  const load = async () => {
    if (!examId) return;
    try {
      const loaded = await getProctorEvents(examId);
      setEvents(loaded);
      if (loaded[0]?.attemptId) startMedia(loaded[0].attemptId);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر تحميل أحداث المراقبة.' : 'Unable to load monitoring events.'));
    }
  };

  const startMedia = (attemptId: string) => {
    if (!examId) return;
    setActiveAttemptId(attemptId);
    peerConnectionRef.current?.close();
    proctorClientRef.current?.disconnect();

    const client = new ProctoringClient(
      (message) => {
        const payload = message.payload as RTCSessionDescriptionInit | RTCIceCandidateInit | undefined;
        if (message.type === 'signal' && payload) {
          if ('sdp' in payload) {
            void pc.setRemoteDescription(payload as RTCSessionDescriptionInit).then(() => {
              if ((payload as RTCSessionDescriptionInit).type === 'offer') {
                void pc.createAnswer().then((answer) => pc.setLocalDescription(answer).then(() => {
                  client.send({ type: 'signal', attemptId, payload: answer });
                }));
              }
            });
          } else {
            void pc.addIceCandidate(payload as RTCIceCandidateInit).catch(() => undefined);
          }
        }
        if (message.type === 'peer_joined' && message.role === 'student') {
          client.send({ type: 'status', attemptId, media: { transport: 'proctor_joined' } });
        }
      },
      (connected) => setConnectionStatus(connected ? 'connected' : 'reconnecting'),
    );
    const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
    void client.getIceServers().then((iceServers) => pc.setConfiguration({ iceServers }));
    peerConnectionRef.current = pc;
    pc.ontrack = (event) => {
      if (remoteVideoRef.current && event.streams[0]) {
        remoteVideoRef.current.srcObject = event.streams[0];
        void remoteVideoRef.current.play().catch(() => undefined);
      }
    };
    pc.onicecandidate = (event) => {
      if (event.candidate) client.send({ type: 'signal', attemptId, payload: event.candidate.toJSON() });
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setConnectionStatus('connected');
      else if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') setConnectionStatus('reconnecting');
    };
    proctorClientRef.current = client;
    client.connect(attemptId, examId);
  };

  const review = async (eventId: string, status: 'reviewed' | 'dismissed') => {
    try {
      await reviewProctorEvent(eventId, status);
      toast.success(isAr ? 'تمت مراجعة الحدث من قبل الإنسان.' : 'Event reviewed by an authorized reviewer.');
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : (isAr ? 'تعذر حفظ المراجعة.' : 'Unable to save review.'));
    }
  };

  return (
    <PortalPage
      title={isAr ? 'لوحة المراقبة الإلكترونية' : 'Electronic Proctor Monitoring'}
      subtitle={isAr ? 'مراجعة بشرية للأحداث فقط؛ لا تصنيف آلي للخداع' : 'Human review of persisted events only; no automated cheating classification'}
      breadcrumbs={[{ label: isAr ? 'بوابة المحاضر' : 'Instructor Portal', path: `/${locale}/instructor/dashboard` }, { label: isAr ? 'المراقبة' : 'Monitoring' }]}
      locale={locale}
    >
      <div className="space-y-4">
        <div className="flex gap-2 rounded-2xl border border-[#DCE3EB] bg-white p-4">
          <input value={examId} onChange={(event) => setExamId(event.target.value)} placeholder={isAr ? 'معرّف الاختبار' : 'Examination ID'} className="flex-1 rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs" />
          <button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-lg bg-[#082B50] px-4 py-2 text-xs font-bold text-white"><RefreshCw size={13} />{isAr ? 'تحديث' : 'Refresh'}</button>
        </div>
        {activeAttemptId && (
          <div className="rounded-2xl border border-[#DCE3EB] bg-white p-4">
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs font-bold text-[#102033]">{isAr ? 'البث المباشر للتلميح المصرح به' : 'Authorized live monitoring stream'}</div>
              <div className={`text-[10px] font-bold ${connectionStatus === 'connected' ? 'text-emerald-700' : 'text-amber-700'}`}>
                {connectionStatus === 'connected' ? (isAr ? 'متصل' : 'Connected') : connectionStatus === 'reconnecting' ? (isAr ? 'إعادة الاتصال' : 'Reconnecting') : (isAr ? 'غير متصل' : 'Disconnected')}
              </div>
            </div>
            <video ref={remoteVideoRef} autoPlay playsInline muted className="aspect-video w-full rounded-xl bg-[#061E38] object-cover" />
            <div className="mt-2 text-[10px] text-[#607086]">
              {isAr ? 'البث مرئي للمحاضر المفوض فقط ولا يُعد دليلاً آلياً للغش.' : 'The stream is visible only to an authorized instructor and is not automatic evidence of misconduct.'}
            </div>
          </div>
        )}
        {events.length === 0 ? (
          <div className="rounded-2xl border border-[#DCE3EB] bg-white p-10 text-center text-xs text-[#607086]">{isAr ? 'لا توجد أحداث متاحة للمراجعة.' : 'No events available for review.'}</div>
        ) : events.map((event) => (
          <div key={event.id} className="rounded-2xl border border-[#DCE3EB] bg-white p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-[#102033]"><ShieldAlert size={16} />{event.eventType}</div>
                <div className="mt-1 text-[10px] text-[#607086]">{new Date(event.occurredAt).toLocaleString()} · {event.severity} · {event.reviewStatus}</div>
              </div>
              {event.reviewStatus === 'pending' && (
                <div className="flex gap-2">
                  <button type="button" onClick={() => review(event.id, 'reviewed')} className="rounded-lg bg-[#082B50] px-3 py-2 text-xs font-bold text-white">{isAr ? 'مراجعة' : 'Review'}</button>
                  <button type="button" onClick={() => review(event.id, 'dismissed')} className="rounded-lg border border-[#DCE3EB] px-3 py-2 text-xs font-bold text-[#607086]">{isAr ? 'رفض الحدث' : 'Dismiss'}</button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </PortalPage>
  );
};
