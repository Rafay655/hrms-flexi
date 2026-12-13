"use client";

import { useState } from "react";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LogOut, Loader2, AlertTriangle, FileCheck, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useAppSelector } from "@/store/hooks";
import { peopleHubExitService } from "@/services/people-hub-exit.service";
import { ClearanceStatusBadge } from "./_components/ClearanceStatusBadge";

function formatDate(value?: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export default function ExitDetailPage() {
  const params = useParams<{ id: string }>();
  const exitId = params.id;
  const permissions = useAppSelector((state) => state.auth.permissions);
  const canViewClearance =
    permissions.includes("view-exit-clearance") || permissions.includes("manage-exit-clearance");
  const canManageClearance = permissions.includes("manage-exit-clearance");

  const queryClient = useQueryClient();
  const [signOffTarget, setSignOffTarget] = useState<string | null>(null);
  const [signOffRemarks, setSignOffRemarks] = useState("");
  const [waiveTarget, setWaiveTarget] = useState<string | null>(null);
  const [waiveReason, setWaiveReason] = useState("");
  const [recheckOutcomeBanner, setRecheckOutcomeBanner] = useState<string | null>(null);

  const invalidateExitAndClearance = () => {
    queryClient.invalidateQueries({ queryKey: ["people-hub", "exits", exitId] });
    queryClient.invalidateQueries({ queryKey: ["people-hub", "exits", exitId, "clearance"] });
  };

  const signOffMutation = useMutation({
    mutationFn: (clearanceId: string) => peopleHubExitService.signOffClearance(exitId, clearanceId, signOffRemarks || undefined),
    onSuccess: () => {
      toast.success("Clearance item signed off.");
      setSignOffTarget(null);
      setSignOffRemarks("");
      invalidateExitAndClearance();
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || "Could not sign off this item.");
      invalidateExitAndClearance();
    },
  });

  const waiveMutation = useMutation({
    mutationFn: (clearanceId: string) => peopleHubExitService.waiveClearance(exitId, clearanceId, waiveReason),
    onSuccess: () => {
      toast.success("Clearance item waived.");
      setWaiveTarget(null);
      setWaiveReason("");
      invalidateExitAndClearance();
    },
    onError: (error: any) => {
      toast.error(error?.response?.data?.message || "Could not waive this item.");
      invalidateExitAndClearance();
    },
  });

  const recheckMutation = useMutation({
    mutationFn: () => peopleHubExitService.recheckClearance(exitId),
    onMutate: () => {
      setRecheckOutcomeBanner(null);
    },
    onSuccess: (result) => {
      if (result.outcome === "cleared") toast.success("Exit cleared.");
      else if (result.outcome === "already_cleared") toast.info("This exit was already cleared.");
      else if (result.outcome === "blocked_assets") toast.warning("Assets are still outstanding.");
      else if (result.outcome === "pending_checklist") toast.warning("Checklist items are still pending — AMS was not checked.");
      else if (result.outcome === "blocked_tier3_handoff") {
        setRecheckOutcomeBanner("blocked_tier3_handoff");
        toast.warning("A payroll loan recovery handoff is still pending — clearance is blocked until the payroll period is locked.");
      }
      invalidateExitAndClearance();
    },
    onError: (error: any) => {
      const parsed = peopleHubExitService.parseRecheckErrorResponse(error?.response);
      if (parsed?.outcome === "asset_check_unavailable") {
        setRecheckOutcomeBanner("asset_check_unavailable");
      } else {
        toast.error(error?.response?.data?.message || "Recheck failed.");
      }
      invalidateExitAndClearance();
    },
  });

  const exitQuery = useQuery({
    queryKey: ["people-hub", "exits", exitId],
    queryFn: () => peopleHubExitService.getExit(exitId),
  });

  const clearanceQuery = useQuery({
    queryKey: ["people-hub", "exits", exitId, "clearance"],
    queryFn: () => peopleHubExitService.getClearance(exitId),
    enabled: canViewClearance,
  });

  if (exitQuery.isLoading) {
    return (
      <div className="p-3 bg-white min-h-screen flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-brand-700" />
      </div>
    );
  }

  if (exitQuery.isError || !exitQuery.data) {
    return (
      <div className="p-3 bg-white min-h-screen">
        <Card className="border border-gray-200 shadow-sm">
          <CardContent className="p-6 text-center">
            <AlertTriangle className="h-10 w-10 text-brand-500 mx-auto mb-3" />
            <p className="text-brand-900 font-semibold">Could not load this exit.</p>
            <p className="text-brand-700 text-sm mt-1">Please refresh the page or try again shortly.</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  const exit = exitQuery.data;

  return (
    <div className="p-3 bg-white min-h-screen">
      <div className="space-y-4">
        <Card className="bg-linear-to-r from-brand-900 via-[#3D355D] to-[#8379ad] border border-gray-200 shadow-sm overflow-hidden">
          <div className="p-6 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-sm">
              <LogOut className="h-6 w-6 text-white" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-white">{exit.employee?.name ?? "Exit Case"}</h1>
              <p className="mt-1 text-sm text-white/80">
                {exit.employee?.employee_code} — {exit.status_label}
              </p>
            </div>
          </div>
        </Card>

        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            {canViewClearance && <TabsTrigger value="clearance">Clearance</TabsTrigger>}
          </TabsList>

          <TabsContent value="overview">
            <Card className="border border-gray-200 shadow-sm">
              <CardHeader className="border-b border-gray-200">
                <CardTitle className="text-xl font-bold text-brand-900">Exit Details</CardTitle>
                <CardDescription className="text-brand-700">{exit.exit_type}</CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <div className="text-xs text-brand-700">Last Working Date</div>
                    <div className="font-semibold text-brand-900">{formatDate(exit.last_working_date)}</div>
                  </div>
                  <div>
                    <div className="text-xs text-brand-700">Status</div>
                    <Badge className="bg-brand-800 text-white border-transparent">{exit.status_label}</Badge>
                  </div>
                </div>
                <div>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="text-brand-700">Clearance progress</span>
                    <span className="font-semibold text-brand-900">{exit.clearance_percentage}%</span>
                  </div>
                  <Progress value={exit.clearance_percentage} className="h-2" />
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {canViewClearance && (
            <TabsContent value="clearance" className="space-y-4">
              {clearanceQuery.isLoading && (
                <div className="flex justify-center p-8">
                  <Loader2 className="h-6 w-6 animate-spin text-brand-700" />
                </div>
              )}

              {clearanceQuery.isError && (
                <Card className="border border-gray-200 shadow-sm">
                  <CardContent className="p-6 text-center text-brand-700">
                    Could not load clearance details. Please try again.
                  </CardContent>
                </Card>
              )}

              {clearanceQuery.data && (
                <>
                  <Card className="border border-gray-200 shadow-sm">
                    <CardHeader className="border-b border-gray-200 flex flex-row items-center justify-between">
                      <div>
                        <CardTitle className="text-lg font-bold text-brand-900 flex items-center gap-2">
                          <ShieldCheck className="h-4 w-4 text-brand-800" />
                          Asset Clearance
                        </CardTitle>
                        <CardDescription className="text-brand-700">
                          What must this employee return before clearance can proceed?
                        </CardDescription>
                      </div>
                      <ClearanceStatusBadge result={clearanceQuery.data.asset_clearance} />
                    </CardHeader>
                    <CardContent className="p-6">
                      {clearanceQuery.data.asset_clearance.status === "unavailable" ? (
                        <p className="text-sm text-brand-700">
                          Asset status could not be retrieved from AMS. This is not a confirmation that nothing is
                          outstanding.
                        </p>
                      ) : clearanceQuery.data.asset_clearance.outstanding_assets.length === 0 &&
                        (clearanceQuery.data.asset_clearance.outstanding_software_seats ?? []).length === 0 ? (
                        <p className="text-sm text-brand-700">No outstanding assets.</p>
                      ) : (
                        <div className="space-y-2">
                          {clearanceQuery.data.asset_clearance.outstanding_assets.map((asset) => (
                            <div
                              key={asset.assignment_uuid}
                              className="flex items-center justify-between rounded-lg border border-gray-200 p-3"
                            >
                              <div>
                                <div className="font-semibold text-brand-900">{asset.asset_name ?? "Unnamed asset"}</div>
                                <div className="text-xs text-brand-700">{asset.asset_tag}</div>
                              </div>
                              <div className="text-xs text-brand-700">Assigned {formatDate(asset.assigned_date)}</div>
                            </div>
                          ))}
                          {(clearanceQuery.data.asset_clearance.outstanding_software_seats ?? []).map((seat) => (
                            <div
                              key={seat.assignment_uuid}
                              className="flex items-center justify-between rounded-lg border border-gray-200 p-3"
                            >
                              <div>
                                <div className="font-semibold text-brand-900">{seat.license_name ?? "Software license"}</div>
                                <div className="text-xs text-brand-700">
                                  Software seat — IT must revoke it in AMS, then recheck clearance
                                </div>
                              </div>
                              <div className="text-xs text-brand-700">Assigned {formatDate(seat.assigned_date)}</div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="border border-gray-200 shadow-sm">
                    <CardHeader className="border-b border-gray-200">
                      <CardTitle className="text-lg font-bold text-brand-900 flex items-center gap-2">
                        <FileCheck className="h-4 w-4 text-brand-800" />
                        Clearance Checklist
                      </CardTitle>
                      <CardDescription className="text-brand-700">
                        {clearanceQuery.data.clearance_percentage}% complete
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="p-6 space-y-3">
                      {clearanceQuery.data.items.length === 0 && (
                        <p className="text-sm text-brand-700">No checklist items are configured for this company.</p>
                      )}
                      {clearanceQuery.data.items.map((clearanceItem) => (
                        <div key={clearanceItem.id} className="rounded-lg border border-gray-200 p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="font-semibold text-brand-900">{clearanceItem.item?.name}</div>
                              <div className="text-xs text-brand-700">
                                Responsible: {clearanceItem.item?.responsible_role?.replace("_", " ")}
                              </div>
                            </div>
                            <Badge
                              className={
                                clearanceItem.status === "pending"
                                  ? "bg-brand-500 text-white border-transparent"
                                  : clearanceItem.status === "cleared"
                                    ? "bg-brand-700 text-white border-transparent"
                                    : "bg-brand-300 text-brand-900 border-transparent"
                              }
                            >
                              {clearanceItem.status}
                            </Badge>
                          </div>
                          {clearanceItem.status === "cleared" && clearanceItem.cleared_by && (
                            <div className="mt-2 text-xs text-brand-700">
                              Cleared by {clearanceItem.cleared_by.name} on {formatDate(clearanceItem.cleared_at)}
                            </div>
                          )}
                          {clearanceItem.status === "waived" && clearanceItem.waived_by && (
                            <div className="mt-2 text-xs text-brand-700">
                              Waived by {clearanceItem.waived_by.name}: {clearanceItem.waive_reason}
                            </div>
                          )}
                          {clearanceItem.status === "pending" && canManageClearance && (
                            <div className="mt-3 flex gap-2">
                              <Button
                                size="sm"
                                className="bg-brand-800 text-white hover:bg-brand-900"
                                onClick={() => setSignOffTarget(clearanceItem.id)}
                              >
                                Sign Off
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-brand-500 text-brand-600"
                                onClick={() => setWaiveTarget(clearanceItem.id)}
                              >
                                Waive
                              </Button>
                            </div>
                          )}
                        </div>
                      ))}
                    </CardContent>
                  </Card>
                  {canManageClearance && (
                    <div className="flex items-center justify-between rounded-xl border border-brand-300 bg-brand-100/40 p-4">
                      <div>
                        <p className="text-sm font-semibold text-brand-900">Recheck Clearance</p>
                        <p className="text-xs text-brand-700">Re-evaluate the checklist and AMS asset status now.</p>
                        {recheckOutcomeBanner === "asset_check_unavailable" && (
                          <p className="mt-2 text-xs font-semibold text-brand-800">
                            Could not verify asset-return status. Please try again shortly.
                          </p>
                        )}
                        {recheckOutcomeBanner === "blocked_tier3_handoff" && (
                          <p className="mt-2 text-xs font-semibold text-brand-800">
                            A payroll loan recovery handoff is still pending — clearance is blocked until the payroll period is locked.
                          </p>
                        )}
                      </div>
                      <Button
                        className="bg-brand-800 text-white hover:bg-brand-900"
                        disabled={recheckMutation.isPending}
                        onClick={() => recheckMutation.mutate()}
                      >
                        Recheck
                      </Button>
                    </div>
                  )}
                </>
              )}
            </TabsContent>
          )}
        </Tabs>
      </div>

      <Dialog open={!!signOffTarget} onOpenChange={(open) => !open && setSignOffTarget(null)}>
        <DialogContent className="border border-gray-200 bg-white">
          <DialogHeader>
            <DialogTitle className="text-brand-900">Sign off this clearance item?</DialogTitle>
            <DialogDescription className="text-brand-700">
              This may immediately clear the exit and create a Final Settlement if it&apos;s the last outstanding item
              and AMS reports no outstanding assets.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={signOffRemarks}
            onChange={(e) => setSignOffRemarks(e.target.value)}
            placeholder="Remarks (optional)"
            className="border-gray-200"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setSignOffTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-brand-800 text-white hover:bg-brand-900"
              disabled={signOffMutation.isPending}
              onClick={() => signOffTarget && signOffMutation.mutate(signOffTarget)}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!waiveTarget} onOpenChange={(open) => !open && setWaiveTarget(null)}>
        <DialogContent className="border border-gray-200 bg-white">
          <DialogHeader>
            <DialogTitle className="text-brand-900">Waive this clearance item?</DialogTitle>
            <DialogDescription className="text-brand-700">
              A reason is required and will be recorded against this item.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            value={waiveReason}
            onChange={(e) => setWaiveReason(e.target.value)}
            placeholder="Reason for waiving (required, at least 5 characters)"
            className="border-gray-200"
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setWaiveTarget(null)}>
              Cancel
            </Button>
            <Button
              className="bg-brand-600 text-white hover:bg-brand-700"
              disabled={waiveMutation.isPending || waiveReason.trim().length < 5}
              onClick={() => waiveTarget && waiveMutation.mutate(waiveTarget)}
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
