import { useState, useEffect } from "react";
import PageHeader from "@/components/shared/PageHeader";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ScanFace, ShieldCheck, AlertTriangle, Clock, Camera, CheckCircle2 } from "@/lib/icons";
import SetupFaceReferenceModal from "@/components/teacher/SetupFaceReferenceModal";

export default function TeacherFaceSetupGate({ teacher }) {
  const [showSetup, setShowSetup] = useState(false);
  const [photoStatus, setPhotoStatus] = useState(teacher?.photo_status || "none");

  useEffect(() => {
    setPhotoStatus(teacher?.photo_status || "none");
  }, [teacher?.photo_status, teacher?.reference_photo_url]);

  const isPending = photoStatus === "pending_approval";
  const isRejected = photoStatus === "rejected";
  const needsSetup = !isPending && !isRejected;

  return (
    <div>
      <PageHeader title="My Attendance" description="Clock in and out using your device GPS" />
      <div className="max-w-lg">
        <Card className="border-0 shadow-sm p-6 space-y-5">
          {/* Header */}
          <div className="flex items-center gap-3">
            <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center">
              <ScanFace className="h-6 w-6 text-primary" />
            </div>
            <div>
              <h2 className="font-semibold text-lg">Face Recognition Setup</h2>
              <p className="text-sm text-muted-foreground">Required before you can clock in</p>
            </div>
          </div>

          {/* Why */}
          <div className="rounded-xl bg-muted/50 p-4 space-y-2">
            <h3 className="text-sm font-medium">Why is this required?</h3>
            <p className="text-sm text-muted-foreground">
              Your school uses face recognition to verify it's really you clocking in. This prevents
              proxy attendance and keeps accurate records. Your photo is private and never shared.
            </p>
          </div>

          {/* Pending state */}
          {isPending && (
            <div className="flex items-start gap-2 rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-800">
              <Clock className="h-5 w-5 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-medium">Awaiting admin approval</p>
                <p className="text-xs text-amber-700 mt-0.5">
                  Your photo has been submitted. An admin must approve it before you can clock in. Check
                  back later.
                </p>
              </div>
            </div>
          )}

          {/* Rejected state */}
          {isRejected && (
            <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 p-4 text-sm text-red-700">
              <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5 text-red-600" />
              <div>
                <p className="font-medium">Photo was not approved</p>
                <p className="text-xs text-red-600 mt-0.5">
                  Your previous submission was rejected. Please submit a new photo following the
                  guidelines below.
                </p>
              </div>
            </div>
          )}

          {/* Photo guidance + setup button */}
          {needsSetup && (
            <>
              <div className="space-y-3">
                <h3 className="text-sm font-medium">Tips for a good reference photo</h3>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                    Face clearly visible, looking directly at the camera
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                    Good lighting, avoid shadows or backlight
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                    No sunglasses, hats, or face coverings
                  </li>
                  <li className="flex items-start gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
                    Neutral expression, mouth closed
                  </li>
                </ul>
              </div>
              <Button className="w-full rounded-xl" onClick={() => setShowSetup(true)}>
                <Camera className="h-4 w-4 mr-2" />
                {isRejected ? "Submit New Photo" : "Set Up Face Recognition"}
              </Button>
            </>
          )}

          {/* Privacy */}
          <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-800">
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600" />
            <p className="text-xs text-emerald-700">
              Your photo is private and secure. It is stored securely and used only to verify your
              identity when clocking in. It is never shared with anyone.
            </p>
          </div>
        </Card>

        <SetupFaceReferenceModal
          open={showSetup}
          onClose={() => setShowSetup(false)}
          teacher={teacher}
          onSaved={(result) => {
            if (result.status === "pending_approval") {
              setPhotoStatus("pending_approval");
            }
          }}
        />
      </div>
    </div>
  );
}