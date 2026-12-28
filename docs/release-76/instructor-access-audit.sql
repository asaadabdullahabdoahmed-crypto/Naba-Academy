-- Read-only. Run in the Neon SQL editor on the intended production branch.
-- No user names, emails, credentials, or changes are included.
WITH required(code) AS (VALUES
 ('academic.sections.read'), ('academic.sections.manage'),
 ('academic.assessments.manage'), ('academic.grades.manage'))
SELECT required.code AS permission_code,
       p.id IS NOT NULL AS definition_exists,
       rp.role_id IS NOT NULL AS granted_to_instructor
FROM required
LEFT JOIN permissions p ON p.code=required.code
LEFT JOIN roles r ON r.code='instructor'
LEFT JOIN role_permissions rp ON rp.permission_id=p.id AND rp.role_id=r.id
ORDER BY required.code;

SELECT count(*) AS active_assignments,
       count(*) FILTER (WHERE 1 = (
         SELECT count(*) FROM user_role_assignments ura JOIN roles r ON r.id=ura.role_id
         WHERE ura.user_id=a.teacher_user_id AND r.code='instructor'
           AND ura.scope_type='department' AND ura.scope_id=c.department_id
           AND ura.revoked_at IS NULL AND ura.assigned_at<=now()
       )) AS assignments_with_unique_department_role
FROM academic_teacher_section_assignments a
JOIN academic_sections s ON s.id=a.section_id
JOIN course_offerings o ON o.id=s.course_offering_id
JOIN courses c ON c.id=o.course_id
WHERE a.status='active';
