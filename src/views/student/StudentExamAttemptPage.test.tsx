import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter,Route,Routes} from 'react-router-dom';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {StudentExamAttemptPage} from './StudentExamAttemptPage';
import {getScheduledExamination,startExamination,saveExaminationAnswer,submitExaminationAttempt} from '../../services/assessmentClient';
import {startLiveProctoring} from '../../services/liveProctoring';
const mocks=vi.hoisted(()=>({ice:vi.fn(),gum:vi.fn(),stopVideo:vi.fn(),stopAudio:vi.fn(),closePeer:vi.fn()}));
vi.mock('../../services/assessmentClient',()=>({getScheduledExamination:vi.fn(),startExamination:vi.fn(),saveExaminationAnswer:vi.fn(),submitExaminationAttempt:vi.fn(),recordProctorEvent:vi.fn().mockResolvedValue({recorded:true})}));
vi.mock('../../services/liveProctoring',()=>({startLiveProctoring:vi.fn()}));
vi.mock('../../services/proctoringClient',()=>({ProctoringClient:class{checkMediaRelay=mocks.ice;disconnect=vi.fn();}}));
const exam={id:'exam-1',sectionId:'s',titleAr:'اختبار',titleEn:'Test exam',type:'quiz' as const,durationMinutes:10,maxAttempts:1,totalMarks:10,startsAt:'2026-01-01',endsAt:'2027-01-01',status:'scheduled',requiresProctoring:false,instructions:null};
const attempt={attemptId:'a1',examId:'exam-1',startTime:'2026-01-01',durationMinutes:10,remainingSeconds:600,serverEndsAt:'2027-01-01',requiresProctoring:false,savedAnswers:[],questions:[{id:'q1',questionNumber:1,questionType:'short_answer' as const,textAr:'اشرح',textEn:'Explain AI',optionsAr:null,optionsEn:null,points:10}]};
function page(){return render(<MemoryRouter initialEntries={['/en/student/exams/exam-1/attempt']}><Routes><Route path="/:locale/student/exams/:examId/attempt" element={<StudentExamAttemptPage locale="en"/>}/></Routes></MemoryRouter>);}
beforeEach(()=>{
 vi.clearAllMocks();vi.mocked(getScheduledExamination).mockResolvedValue({...exam});vi.mocked(startExamination).mockResolvedValue({...attempt});
 vi.mocked(saveExaminationAnswer).mockResolvedValue({saved:true,questionId:'q1',savedAt:'now'});
 vi.mocked(submitExaminationAttempt).mockResolvedValue({attemptId:'a1',submittedAt:'now',status:'graded',scorePublished:false});
 vi.mocked(startLiveProctoring).mockReturnValue(mocks.closePeer);mocks.ice.mockResolvedValue([{urls:'turn:relay.example.test:3478'}]);
 Object.defineProperty(navigator,'onLine',{configurable:true,value:true});
 const video={kind:'video',readyState:'live',stop:mocks.stopVideo,addEventListener:vi.fn()};const audio={kind:'audio',readyState:'live',stop:mocks.stopAudio,addEventListener:vi.fn()};
 mocks.gum.mockResolvedValue({getTracks:()=>[video,audio],getVideoTracks:()=>[video],getAudioTracks:()=>[audio]});
 Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:mocks.gum}});
 vi.spyOn(HTMLMediaElement.prototype,'play').mockResolvedValue(undefined);
});
afterEach(()=>{cleanup();vi.restoreAllMocks();});
describe('Examination session',()=>{
 it('starts a standard examination only after consent, without opening the camera',async()=>{
  page();const start=await screen.findByRole('button',{name:'Start examination'});expect(start.hasAttribute('disabled')).toBe(true);
  fireEvent.click(screen.getByRole('checkbox',{name:'Consent'}));fireEvent.click(start);
  await screen.findByRole('textbox',{name:'Explain AI'});expect(mocks.gum).not.toHaveBeenCalled();
  expect(startExamination).toHaveBeenCalledWith('exam-1',{camera:false,microphone:false,network:true});
 });
 it('includes the latest text in submission even if the field has not blurred',async()=>{
  page();await screen.findByRole('button',{name:'Start examination'});fireEvent.click(screen.getByRole('checkbox',{name:'Consent'}));fireEvent.click(screen.getByRole('button',{name:'Start examination'}));
  fireEvent.change(await screen.findByRole('textbox',{name:'Explain AI'}),{target:{value:'Latest answer'}});
  fireEvent.click(screen.getByRole('button',{name:'Submit examination'}));
  await waitFor(()=>expect(submitExaminationAttempt).toHaveBeenCalledWith('a1',[{questionId:'q1',answerPayload:{text:'Latest answer'}}]));
  expect(await screen.findByText('Examination submitted. Camera and microphone stopped.')).toBeTruthy();
 });
 it('requires explicit hardware consent for monitored examinations and stops all tracks after submission',async()=>{
  vi.mocked(getScheduledExamination).mockResolvedValue({...exam,requiresProctoring:true});vi.mocked(startExamination).mockResolvedValue({...attempt,requiresProctoring:true});page();
  const check=await screen.findByRole('button',{name:'Check camera and microphone'});expect(check.hasAttribute('disabled')).toBe(true);expect(mocks.gum).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('checkbox',{name:'Consent'}));fireEvent.click(check);
  await waitFor(()=>expect(screen.getByRole('button',{name:'Start examination'}).hasAttribute('disabled')).toBe(false));
  fireEvent.click(screen.getByRole('button',{name:'Start examination'}));await screen.findByRole('textbox',{name:'Explain AI'});
  await waitFor(()=>expect(startLiveProctoring).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button',{name:'Submit examination'}));await screen.findByText('Examination submitted. Camera and microphone stopped.');
  expect(mocks.stopVideo).toHaveBeenCalled();expect(mocks.stopAudio).toHaveBeenCalled();expect(mocks.closePeer).toHaveBeenCalled();
 });
 it('does not open camera or consume an attempt when the monitoring API is unavailable',async()=>{
  vi.mocked(getScheduledExamination).mockResolvedValue({...exam,requiresProctoring:true});mocks.ice.mockRejectedValue(new Error('Monitoring service unavailable'));page();
  await screen.findByRole('checkbox',{name:'Consent'});fireEvent.click(screen.getByRole('checkbox',{name:'Consent'}));fireEvent.click(screen.getByRole('button',{name:'Check camera and microphone'}));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent','Monitoring service unavailable');expect(mocks.gum).not.toHaveBeenCalled();expect(startExamination).not.toHaveBeenCalled();
 });
 it('keeps a failed submission available for retry',async()=>{
  vi.mocked(submitExaminationAttempt).mockRejectedValue(new Error('Submission unavailable'));page();await screen.findByRole('checkbox',{name:'Consent'});
  fireEvent.click(screen.getByRole('checkbox',{name:'Consent'}));fireEvent.click(screen.getByRole('button',{name:'Start examination'}));await screen.findByRole('textbox',{name:'Explain AI'});
  fireEvent.click(screen.getByRole('button',{name:'Submit examination'}));await screen.findByText('Submission unavailable');
  await waitFor(()=>expect(screen.getByRole('button',{name:'Submit examination'}).hasAttribute('disabled')).toBe(false));expect(screen.getByRole('textbox',{name:'Explain AI'})).toBeTruthy();
 });
});
