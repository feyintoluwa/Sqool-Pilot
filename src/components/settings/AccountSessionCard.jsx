import { useState } from "react";
import { base44 } from "@/api/base44Client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Icon from "@/components/ui/icon";
import DeleteAccountDialog from "@/components/shared/DeleteAccountDialog";

export default function AccountSessionCard() {
  const [deleteAccountOpen, setDeleteAccountOpen] = useState(false);

  const handleLogout = () => {
    base44.auth.logout("/");
  };

  return (
    <>
      <Card className="border shadow-sm p-6 rounded-none">
        <div className="flex items-center gap-3 mb-5">
          <div className="h-10 w-10 rounded-none bg-[#F3F3FE] dark:bg-[#191B23] border border-[#C3C6D7] dark:border-[#434654] flex items-center justify-center text-[#0A52D4] dark:text-[#B4C5FF]">
            <Icon name="manage_accounts" style={{ fontSize: "20px" }} />
          </div>
          <div>
            <h3 className="font-semibold">Account &amp; Session</h3>
            <p className="text-sm text-muted-foreground">
              Sign out of this device or permanently delete your personal account
            </p>
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4 p-4 rounded-none border border-[#C3C6D7] dark:border-[#434654] bg-[#F3F3FE]/50 dark:bg-[#191B23]">
            <div className="min-w-0">
              <p className="font-medium text-sm">Log Out</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                End your current session on this browser or device.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleLogout}
              className="rounded-none shrink-0 gap-1.5"
            >
              <Icon name="logout" style={{ fontSize: "16px" }} />
              <span>Logout</span>
            </Button>
          </div>

          <div className="flex items-center justify-between gap-4 p-4 rounded-none border border-destructive/30 bg-destructive/5">
            <div className="min-w-0">
              <p className="font-medium text-sm text-destructive">Delete My Account</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Permanently remove your personal Sqool Pilot login account.
              </p>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteAccountOpen(true)}
              className="rounded-none border-destructive text-destructive hover:bg-destructive hover:text-white shrink-0 gap-1.5"
            >
              <Icon name="person_remove" style={{ fontSize: "16px" }} />
              <span>Delete My Account</span>
            </Button>
          </div>
        </div>
      </Card>

      <DeleteAccountDialog open={deleteAccountOpen} onOpenChange={setDeleteAccountOpen} />
    </>
  );
}
