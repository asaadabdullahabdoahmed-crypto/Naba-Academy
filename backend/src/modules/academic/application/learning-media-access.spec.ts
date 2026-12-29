import {ForbiddenException} from '@nestjs/common';
import {RemainingAcademicService} from './remaining-academic.service';
import {
  AcademicSectionEntity,
  AcademicStudentEnrollmentEntity,
} from '../infrastructure/persistence/academic-operations.entity';

function setup(){
  const module={
    id:'module-1',sectionId:'section-1',status:'published',
  };
  const lesson={
    id:'lesson-1',moduleId:module.id,status:'published',
    contentType:'document',
    privateObjectKey:'learning/module-1/lesson-1',
  };

  const modules={
    findOneBy:jest.fn().mockResolvedValue(module),
  };
  const lessons={
    findOneBy:jest.fn().mockResolvedValue(lesson),
    create:jest.fn((value:unknown)=>value),
  };
  const enrollments={
    findOne:jest.fn().mockResolvedValue({id:'enrollment'}),
  };
  const teachers={
    findOne:jest.fn().mockResolvedValue({id:'assignment'}),
  };
  const sections={
    findOne:jest.fn().mockResolvedValue({
      courseOffering:{course:{departmentId:'department-1'}},
    }),
  };
  const manager={
    save:jest.fn().mockResolvedValue({}),
    query:jest.fn().mockResolvedValue([]),
  };
  const source={
    getRepository:jest.fn((entity:unknown)=>
      entity===AcademicSectionEntity
        ?sections
        :entity===AcademicStudentEnrollmentEntity
          ?enrollments
          :teachers),
    transaction:jest.fn(
      async(run:(m:typeof manager)=>Promise<unknown>)=>run(manager),
    ),
  };
  const authorization={
    assertScopedPermission:jest.fn().mockResolvedValue(undefined),
  };
  const storage={
    checkHealth:jest.fn().mockResolvedValue('up'),
    putObject:jest.fn().mockResolvedValue(undefined),
    deleteObject:jest.fn().mockResolvedValue(undefined),
    headObject:jest.fn().mockResolvedValue({
      exists:true,
      metadata:{size:20,contentType:'application/pdf'},
    }),
    createSignedDownloadUrl:jest.fn().mockResolvedValue(
      'https://storage.example.test/file',
    ),
  };

  const service=Reflect.construct(RemainingAcademicService,[
    modules,
    lessons,
    ...Array(10).fill({}),
    source,
    {get:()=>true},
    authorization,
    storage,
  ]) as RemainingAcademicService;

  const user={
    id:'user-1',
    accountStatus:'active',
    emailVerifiedAt:new Date(),
  } as never;

  const buffer=Buffer.from('%PDF-1.7 test');
  const file={
    buffer,size:buffer.length,mimetype:'application/pdf',
  };
  const input={
    titleAr:'درس',titleEn:'Lesson',displayOrder:1,
  };

  return {
    service,user,module,lesson,lessons,teachers,enrollments,
    authorization,storage,manager,file,input,
  };
}

it('saves a media draft without exposing its object key',async()=>{
  const f=setup();
  const result=await f.service.createMediaLesson(
    f.module.id,f.input,f.file,f.user,
  );
  expect(result.status).toBe('draft');
  expect(result).not.toHaveProperty('privateObjectKey');
  expect(f.manager.query).toHaveBeenCalledWith(
    expect.any(String),
    expect.arrayContaining(['LEARNING_MEDIA_UPLOADED']),
  );
});

it('denies an unassigned teacher before writing storage',async()=>{
  const f=setup();
  f.teachers.findOne.mockResolvedValue(null as never);

  await expect(f.service.createMediaLesson(
    f.module.id,f.input,f.file,f.user,
  )).rejects.toThrow(ForbiddenException);

  expect(f.storage.putObject).not.toHaveBeenCalled();
});

it('denies a teacher outside the permitted department',async()=>{
  const f=setup();
  f.authorization.assertScopedPermission.mockRejectedValue(
    new ForbiddenException(),
  );

  await expect(f.service.createMediaLesson(
    f.module.id,f.input,f.file,f.user,
  )).rejects.toThrow(ForbiddenException);

  expect(f.storage.putObject).not.toHaveBeenCalled();
});

it('removes the uploaded file if database saving fails',async()=>{
  const f=setup();
  f.manager.save.mockRejectedValue(new Error('Save failed'));

  await expect(f.service.createMediaLesson(
    f.module.id,f.input,f.file,f.user,
  )).rejects.toThrow('Save failed');

  expect(f.storage.deleteObject).toHaveBeenCalledWith(
    expect.stringMatching(/^learning\/module-1\//),
  );
});

it('denies an unenrolled student before signing a link',async()=>{
  const f=setup();
  f.enrollments.findOne.mockResolvedValue(null as never);

  await expect(f.service.getStudentLessonMedia(
    f.lesson.id,f.user,
  )).rejects.toThrow(ForbiddenException);

  expect(f.storage.createSignedDownloadUrl).not.toHaveBeenCalled();
});

it('rejects a media key belonging to a different lesson',async()=>{
  const f=setup();
  f.lessons.findOneBy.mockResolvedValue({
    ...f.lesson,
    privateObjectKey:'learning/other/file',
  });

  await expect(f.service.getStudentLessonMedia(
    f.lesson.id,f.user,
  )).rejects.toThrow(ForbiddenException);

  expect(f.storage.headObject).not.toHaveBeenCalled();
});

it('issues an enrolled student a short-lived link',async()=>{
  const f=setup();
  const result=await f.service.getStudentLessonMedia(
    f.lesson.id,f.user,
  );

  expect(result.expiresInSeconds).toBe(120);
  expect(f.storage.createSignedDownloadUrl).toHaveBeenCalledWith(
    'learning/module-1/lesson-1',120,
  );
});
