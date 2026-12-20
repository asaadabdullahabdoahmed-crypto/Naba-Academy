import React from 'react';
import { Locale } from '../../i18n/dictionaries';
import { InstructorAssignmentsPage } from './InstructorAssignmentsPage';

interface InstructorGradingPageProps {
  locale: Locale;
}

export const InstructorGradingPage: React.FC<InstructorGradingPageProps> = ({ locale }) => {
  return <InstructorAssignmentsPage locale={locale} gradingOnly />;
};
