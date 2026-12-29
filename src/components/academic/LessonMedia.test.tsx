import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import {LessonMediaUploadForm,LessonMediaViewer} from './LessonMedia';
import {uploadLearningMedia,getStudentLessonMedia} from '../../services/remainingAcademicClient';

vi.mock('../../services/remainingAcademicClient',()=>({
  uploadLearningMedia:vi.fn(),
  getStudentLessonMedia:vi.fn(),
}));

beforeEach(()=>vi.resetAllMocks());
afterEach(cleanup);

it('uploads a draft using the supplied title when English is omitted',async()=>{
  vi.mocked(uploadLearningMedia).mockResolvedValue({
    id:'lesson-1',moduleId:'module-1',
    contentType:'document',status:'draft',
    titleAr:'Lesson',titleEn:'Lesson',displayOrder:1,
  });
  const created=vi.fn();

  render(<LessonMediaUploadForm
    moduleId="module-1" displayOrder={1} locale="en"
    onBusyChange={vi.fn()} onCreated={created}/>);

  fireEvent.change(screen.getByLabelText('Lesson title'),{
    target:{value:'Lesson'},
  });
  fireEvent.change(screen.getByLabelText('Lesson file'),{
    target:{
      files:[new File(['%PDF-1.7 test'],'lesson.pdf',{
        type:'application/pdf',
      })],
    },
  });
  const submitButton = screen.getByRole('button', {
    name: 'Upload lesson',
  });
  expect(submitButton.hasAttribute('disabled')).toBe(false);
  fireEvent.submit(submitButton.closest('form')!);

  await waitFor(()=>expect(created).toHaveBeenCalled());
  expect(uploadLearningMedia).toHaveBeenCalledWith(
    'module-1',
    {titleAr:'Lesson',titleEn:'Lesson',displayOrder:1},
    expect.any(File),
  );
});

it('opens only a server-issued safe PDF link',async()=>{
  vi.mocked(getStudentLessonMedia).mockResolvedValue({
    url:'https://storage.example.test/file?signature=test',
    contentType:'application/pdf',
    expiresInSeconds:120,
  });

  render(<LessonMediaViewer
    lessonId="lesson-1" kind="document" locale="en"/>);

  const link=await screen.findByRole('link',{name:'Open PDF'});
  expect(link.getAttribute('rel')).toContain('noreferrer');
});

it('rejects an unsafe media URL',async()=>{
  vi.mocked(getStudentLessonMedia).mockResolvedValue({
    url:'javascript:alert(1)',
    contentType:'application/pdf',
    expiresInSeconds:120,
  });

  render(<LessonMediaViewer
    lessonId="lesson-1" kind="document" locale="en"/>);

  await screen.findByRole('alert');
  expect(screen.queryByRole('link',{name:'Open PDF'})).toBeNull();
});

it('rejects an unsupported file before calling the upload API', async () => {
  render(<LessonMediaUploadForm
    moduleId="module-1" displayOrder={1} locale="en"
    onBusyChange={vi.fn()} onCreated={vi.fn()}/>);

  fireEvent.change(screen.getByLabelText('Lesson title'), {
    target: { value: 'Invalid file' },
  });
  fireEvent.change(screen.getByLabelText('Lesson file'), {
    target: {
      files: [new File(['html'], 'lesson.html', {
        type: 'text/html',
      })],
    },
  });

  const button = screen.getByRole('button', { name: 'Upload lesson' });
  fireEvent.submit(button.closest('form')!);

  expect(await screen.findByRole('alert')).toBeTruthy();
  expect(uploadLearningMedia).not.toHaveBeenCalled();
});
