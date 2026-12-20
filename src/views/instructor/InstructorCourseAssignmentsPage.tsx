import React from 'react';
import { useParams } from 'react-router-dom';
import { Locale } from '../../i18n/dictionaries';
import { InstructorAssignmentsPage } from './InstructorAssignmentsPage';

interface InstructorCourseAssignmentsPageProps {
  locale: Locale;
}

export const InstructorCourseAssignmentsPage: React.FC<InstructorCourseAssignmentsPageProps> = ({ locale }) => {
  const { courseId } = useParams<{ courseId: string }>();
  return <InstructorAssignmentsPage locale={locale} courseId={courseId} />;
};
