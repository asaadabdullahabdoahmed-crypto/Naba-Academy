import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {ExaminationWorkspace} from './ExaminationWorkspace';
import {getInstructorExamination,getExaminationAttempts,addExaminationQuestion,scheduleExamination} from '../../services/assessmentClient';
vi.mock('../../services/assessmentClient',()=>({getInstructorExamination:vi.fn(),getExaminationAttempts:vi.fn(),addExaminationQuestion:vi.fn(),scheduleExamination:vi.fn(),getManualAnswers:vi.fn(),gradeManualAnswer:vi.fn(),approveAttempt:vi.fn(),publishExamination:vi.fn()}));
const exam={id:'exam',sectionId:'s1',titleAr:'اختبار',titleEn:'Exam',type:'quiz' as const,status:'draft',durationMinutes:10,maxAttempts:1,totalMarks:10,startsAt:'2027-01-01',endsAt:'2027-01-02',requiresProctoring:true,instructions:null};
beforeEach(()=>{vi.clearAllMocks();vi.mocked(getInstructorExamination).mockResolvedValue({examination:exam,questions:[]});vi.mocked(getExaminationAttempts).mockResolvedValue([]);vi.mocked(addExaminationQuestion).mockResolvedValue({id:'q1'});});
afterEach(cleanup);
function page(){render(<MemoryRouter><ExaminationWorkspace examId="exam" locale="en" onChanged={()=>{}}/></MemoryRouter>);}
it('saves bilingual options with the correct zero-based answer index',async()=>{
 page();await screen.findByLabelText('Arabic question');
 fireEvent.change(screen.getByLabelText('Arabic question'),{target:{value:'سؤال'}});fireEvent.change(screen.getByLabelText('English question'),{target:{value:'Question'}});
 fireEvent.change(screen.getByLabelText('Arabic options: one per line'),{target:{value:'أ\nب'}});fireEvent.change(screen.getByLabelText('English options: same order'),{target:{value:'A\nB'}});
 fireEvent.change(screen.getByLabelText('Correct option number (starting at 1)'),{target:{value:'2'}});fireEvent.click(screen.getByRole('button',{name:'Save question'}));
 await waitFor(()=>expect(addExaminationQuestion).toHaveBeenCalledWith('exam',expect.objectContaining({questionType:'multiple_choice',optionsAr:['أ','ب'],optionsEn:['A','B'],correctAnswer:{selectedIndex:1},displayOrder:1})));
});
it('rejects mismatched bilingual choices before sending the request',async()=>{
 page();await screen.findByLabelText('Arabic question');
 fireEvent.change(screen.getByLabelText('Arabic question'),{target:{value:'سؤال'}});fireEvent.change(screen.getByLabelText('English question'),{target:{value:'Question'}});
 fireEvent.change(screen.getByLabelText('Arabic options: one per line'),{target:{value:'أ\nب'}});fireEvent.change(screen.getByLabelText('English options: same order'),{target:{value:'A'}});
 fireEvent.submit(screen.getByRole('button',{name:'Save question'}).closest('form')!);
 expect(await screen.findByRole('alert')).toHaveProperty('textContent',expect.stringContaining('matching Arabic and English options'));expect(addExaminationQuestion).not.toHaveBeenCalled();
});
it('shows a scheduling failure without claiming success',async()=>{
 vi.mocked(getInstructorExamination).mockResolvedValue({examination:exam,questions:[{id:'q',questionType:'true_false',textAr:'سؤال',textEn:'Question',optionsAr:null,optionsEn:null,correctAnswer:{value:true},points:1,displayOrder:1}]});
 vi.mocked(scheduleExamination).mockRejectedValue(new Error('Question points must equal total marks.'));page();
 const schedule=await screen.findByRole('button',{name:'Schedule examination'});fireEvent.click(schedule);
 expect(await screen.findByRole('alert')).toHaveProperty('textContent',expect.stringContaining('Question points must equal total marks.'));expect(screen.queryByText('Examination scheduled.')).toBeNull();
});
