import { useState, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import BackLink from "@/components/shared/BackLink";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { base44 } from "@/api/base44Client";
import { useSchoolContext } from "@/hooks/useSchoolContext";
import { useSubscription } from "@/hooks/useSubscription";
import { checkStudentLimit } from "@/components/subscription/LimitGuard";
import { syncStudentTermEnrollments } from "@/lib/subjectEnrollment";
import { resolveAdmissionNumberOnSave } from "@/lib/admissionNumber";
import StudentForm from "@/components/students/StudentForm";
import LimitReachedModal from "@/components/subscription/LimitReachedModal";
import PageSkeleton from "@/components/shared/PageSkeleton";
import Icon from "@/components/ui/icon";

const FONT_HEADLINE = { fontFamily: "'Red Hat Text', sans-serif" };
const FONT_BODY = { fontFamily: "'Instrument Sans', sans-serif" };

export default function EnrollStudent() {
  const { school, loading: schoolLoading } = useSchoolContext();
  const { subscription } = useSubscription(school?.id);
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [formResetKey, setFormResetKey] = useState(0);
  const [enrolledStudent, setEnrolledStudent] = useState(null);
  const [limitModal, setLimitModal] = useState(null);

  const { data: students = [] } = useQuery({
    queryKey: ["students", school?.id],
    queryFn: () =>
      base44.entities.Student.filter({ school_id: school.id }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!school?.id,
  });

  const { data: classes = [] } = useQuery({
    queryKey: ["classes", school?.id],
    queryFn: () =>
      base44.entities.ClassRoom.filter({ school_id: school.id }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!school?.id,
  });

  const { data: academicYears = [] } = useQuery({
    queryKey: ["academic-years", school?.id],
    queryFn: () =>
      base44.entities.AcademicYear.filter({ school_id: school.id }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!school?.id,
  });

  const { data: allSubjects = [] } = useQuery({
    queryKey: ["subjects", school?.id],
    queryFn: () =>
      base44.entities.Subject.filter({ school_id: school.id }).then((r) =>
        Array.isArray(r) ? r : r?.items || []
      ),
    enabled: !!school?.id,
  });

  const activeYear = useMemo(
    () => academicYears.find((y) => y.is_current) || academicYears[0] || null,
    [academicYears]
  );

  const existingAdmissionNumbers = useMemo(
    () => students.map((s) => (s.admission_number || "").trim()).filter(Boolean),
    [students]
  );

  const ensureParentLink = async (studentId, studentName, parentEmail) => {
    const email = (parentEmail || "").toLowerCase().trim();
    if (!email || !school?.id) return;
    const existingRaw = await base44.entities.ParentStudentLink.filter({
      school_id: school.id,
      student_id: studentId,
    }).catch(() => []);
    const existing = Array.isArray(existingRaw) ? existingRaw : existingRaw?.items || [];
    const alreadyLinked = existing.find((l) => l.parent_email?.toLowerCase().trim() === email);
    if (!alreadyLinked) {
      await base44.entities.ParentStudentLink.create({
        school_id: school.id,
        parent_id: email,
        parent_email: email,
        student_id: studentId,
        student_name: studentName || "",
        relationship: "Guardian",
        status: "approved",
        link_method: "admin",
      });
      try {
        await base44.functions.invoke("claimAppRole", {
          role: "sync_parent_links",
          email,
          school_id: school.id,
        });
      } catch (_) {}
    }
  };

  const createMutation = useMutation({
    mutationFn: async (rawData) => {
      const check = checkStudentLimit(subscription, students.length);
      if (check) {
        setLimitModal(check.message);
        throw new Error(check.message);
      }
      const { _adm_auto_suggested, ...data } = rawData;
      if (data.admission_number?.trim()) {
        const resolved = await resolveAdmissionNumberOnSave({
          schoolId: school.id,
          admissionNumber: data.admission_number.trim(),
          autoSuggested: Boolean(_adm_auto_suggested),
        });
        data.admission_number = resolved.admission_number;
        if (resolved.adjusted) {
          toast.info(`Admission number updated to ${resolved.admission_number}`, {
            description: `${resolved.previous} was just assigned by another staff member.`,
          });
        }
      }
      const student = await base44.entities.Student.create({
        ...data,
        school_id: school.id,
        status: "active",
      });
      await ensureParentLink(student.id, data.full_name, data.parent_email);
      const cls = classes.find((c) => c.id === data.class_id);
      if (cls) {
        const clsSubjects = allSubjects.filter((s) => s.class_id === cls.id);
        await syncStudentTermEnrollments({
          base44,
          schoolId: school.id,
          student,
          cls,
          classSubjects: clsSubjects,
          academicYearId: activeYear?.id || "",
          term: activeYear?.current_term || "First Term",
        }).catch(() => {});
      }
      return student;
    },
    onSuccess: (student) => {
      qc.invalidateQueries({ queryKey: ["students"] });
      qc.invalidateQueries({ queryKey: ["parent-links"] });
      setEnrolledStudent(student);
      toast.success(`${student.full_name || "Student"} enrolled`);
    },
    onError: (err) => {
      if (!limitModal) {
        toast.error(err?.message || "Couldn't enroll student. Try again.");
      }
    },
  });

  if (schoolLoading) {
    return <PageSkeleton variant="band" rows={5} label="Loading enrollment form" />;
  }

  const termSubtitle = activeYear?.name
    ? `Academic Term ${activeYear.name}`
    : `Academic Year ${new Date().getFullYear()}`;

  return (
    <div
      className="w-full bg-[#F4F7FC] dark:bg-[#11131B] text-[#191B23] dark:text-[#E1E2ED] flex flex-col antialiased pb-8"
      style={FONT_BODY}
    >
      {/* Top Royal Blue Administrative Header */}
      <header
        className="bg-[#0A52D4] text-white px-4 lg:px-6 pb-6 flex flex-col gap-6"
        style={{ paddingTop: "calc(env(safe-area-inset-top, 0px) + 1rem)" }}
      >
        <div className="flex items-center justify-between gap-3">
          <div className="hidden lg:flex flex-col min-w-0">
            <span className="text-[11px] leading-[14px] tracking-[0.6px] font-semibold uppercase text-white truncate">
              {school?.name || "SQOOL PILOT"}
            </span>
            <span className="text-[14px] leading-[20px] font-normal text-white/95 truncate">
              Administration
            </span>
          </div>
          <BackLink
            to="/admin/students"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-white/40 text-white bg-[#0A52D4] text-[11px] leading-[14px] tracking-[0.6px] font-semibold rounded-none hover:bg-[#003CA4] transition-colors duration-100 shrink-0"
          >
            <Icon name="arrow_back" style={{ fontSize: "16px" }} />
            <span>Back</span>
          </BackLink>
        </div>

        <div className="flex flex-col gap-1">
          <span className="text-[12px] leading-[16px] text-white/90">{termSubtitle}</span>
          <h1
            style={FONT_HEADLINE}
            className="text-[28px] lg:text-[34px] leading-[34px] lg:leading-[40px] tracking-[-0.25px] font-bold text-white text-balance"
          >
            Enroll student
          </h1>
        </div>
      </header>

      <div className="flex-1 flex flex-col lg:px-6 lg:pt-4 max-w-3xl lg:max-w-4xl w-full lg:mx-auto">
        {enrolledStudent && (
          <div className="mb-3 mx-4 lg:mx-0 border border-[#0A52D4] bg-white dark:bg-[#1D1F27] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-none">
            <div className="flex items-start gap-2.5 min-w-0">
              <Icon name="check_circle" className="text-[#0A52D4] shrink-0 mt-0.5" style={{ fontSize: "20px" }} />
              <div className="min-w-0">
                <p
                  style={FONT_HEADLINE}
                  className="text-[16px] leading-[22px] font-semibold text-[#191B23] dark:text-[#E1E2ED]"
                >
                  Student enrolled
                </p>
                <p className="text-[12px] leading-[16px] text-[#434654] dark:text-[#C3C6D7]">
                  <span className="font-semibold text-[#191B23] dark:text-white">
                    {enrolledStudent.full_name}
                  </span>{" "}
                  has been registered and added to the active directory.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Link
                to={`/admin/students/${enrolledStudent.id}`}
                className="px-3 py-2 border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE] dark:bg-[#191B23] text-[12px] font-semibold text-[#191B23] dark:text-[#E1E2ED] hover:bg-[#EDEDF8] rounded-none"
              >
                View profile
              </Link>
              <button
                type="button"
                onClick={() => {
                  setEnrolledStudent(null);
                  setFormResetKey((k) => k + 1);
                }}
                className="px-3 py-2 bg-[#0A52D4] text-white text-[12px] font-semibold hover:bg-[#003CA4] rounded-none"
              >
                Enroll another
              </button>
            </div>
          </div>
        )}

        <StudentForm
          key={formResetKey}
          variant="page"
          classes={classes}
          existingAdmissionNumbers={existingAdmissionNumbers}
          existingStudents={students}
          isPending={createMutation.isPending}
          enrolledConfirmation={enrolledStudent}
          submitLabel="Enroll student"
          onCancel={() => navigate("/admin/students")}
          onSubmit={(data) => createMutation.mutate(data)}
        />
      </div>

      <LimitReachedModal
        open={!!limitModal}
        onClose={() => setLimitModal(null)}
        message={limitModal || ""}
        currentPlan={subscription?.current_plan}
      />
    </div>
  );
}
