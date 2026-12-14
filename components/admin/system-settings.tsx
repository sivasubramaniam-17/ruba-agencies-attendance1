"use client"

import type React from "react"
import { useState, useEffect } from "react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Separator } from "@/components/ui/separator"
import { Badge } from "@/components/ui/badge"
import { Settings, Clock, DollarSign, Calendar, AlertTriangle, Save } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { useToast } from "@/hooks/use-toast"
import { getUpcomingMonthsWorkingDays, calculateRates, calculateWorkingHours } from "@/lib/date-utils"

interface SystemSettings {
  id: string
  workingHoursStart: string
  workingHoursEnd: string
  lateThreshold: number
  autoDeductLateArrival: boolean
  autoDeductLeave: boolean
  reportingTime: string
  graceMinutes: number
  lateDeductionType: string
  halfDayThresholdMinutes: number
  halfDayDeductionFraction: number
  unpaidLeaveDeductsFullDay: boolean
  approvedLateWaivesDeduction: boolean
  createdAt: string
  updatedAt: string
}

export function SystemSettings() {
  const [saving, setSaving] = useState(false)
  const [formData, setFormData] = useState({
    workingHoursStart: "09:00",
    workingHoursEnd: "17:00",
    lateThreshold: 0, // No grace period
    autoDeductLateArrival: true,
    autoDeductLeave: true,
    reportingTime: "10:00",
    graceMinutes: 0,
    lateDeductionType: "PROPORTIONAL",
    halfDayThresholdMinutes: 240,
    halfDayDeductionFraction: 0.5,
    unpaidLeaveDeductsFullDay: true,
    approvedLateWaivesDeduction: true,
  })
  const { toast } = useToast()

  // Load once; don't revalidate on focus so it never clobbers in-progress edits.
  // mutate() is exposed as fetchSettings so save handlers can refresh.
  const {
    data,
    isLoading: loading,
    error,
    mutate: fetchSettings,
  } = useSWR<{ settings: SystemSettings | null }>("/api/admin/settings", {
    revalidateOnFocus: false,
  })
  const settings = data?.settings ?? null

  // Seed the editable form whenever fresh settings arrive (initial load / after save).
  useEffect(() => {
    if (data?.settings) {
      setFormData({
        workingHoursStart: data.settings.workingHoursStart,
        workingHoursEnd: data.settings.workingHoursEnd,
        lateThreshold: 0, // Always 0 - no grace period
        autoDeductLateArrival: data.settings.autoDeductLateArrival ?? true,
        autoDeductLeave: data.settings.autoDeductLeave ?? true,
        reportingTime: data.settings.reportingTime ?? "10:00",
        graceMinutes: data.settings.graceMinutes ?? 0,
        lateDeductionType: data.settings.lateDeductionType ?? "PROPORTIONAL",
        halfDayThresholdMinutes: data.settings.halfDayThresholdMinutes ?? 240,
        halfDayDeductionFraction: data.settings.halfDayDeductionFraction ?? 0.5,
        unpaidLeaveDeductsFullDay: data.settings.unpaidLeaveDeductsFullDay ?? true,
        approvedLateWaivesDeduction: data.settings.approvedLateWaivesDeduction ?? true,
      })
    }
  }, [data])

  useEffect(() => {
    if (error) {
      toast({
        title: "Error",
        description: "Failed to load system settings",
        variant: "destructive",
      })
    }
  }, [error, toast])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      setSaving(true)

      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          ...formData,
          lateThreshold: 0, // Force to 0
        }),
      })

      if (response.ok) {
        toast({
          title: "Success",
          description: "System settings updated successfully",
        })
        await fetchSettings()
      } else {
        const error = await response.json()
        toast({
          title: "Error",
          description: error.error || "Failed to update settings",
          variant: "destructive",
        })
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "An error occurred while saving settings",
        variant: "destructive",
      })
    } finally {
      setSaving(false)
    }
  }

  const dailyWorkingHours = calculateWorkingHours(formData.workingHoursStart, formData.workingHoursEnd)
  const upcomingMonths = getUpcomingMonthsWorkingDays(6)

  // Calculate example rates for a ₹10,000 salary
  const exampleSalary = 10000
  const currentMonth = upcomingMonths[0]
  const exampleRates = calculateRates(exampleSalary, currentMonth.workingDays, dailyWorkingHours)

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-pulse text-violet-600 text-lg">Loading system settings...</div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="System Settings"
        subtitle="Configure attendance and salary calculation settings"
        icon={Settings}
        actions={
          <Button
            onClick={handleSubmit}
            disabled={saving}
            className="bg-white font-semibold text-violet-700 shadow-sm hover:bg-violet-50 disabled:opacity-60"
          >
            <Save className="mr-2 h-4 w-4" />
            {saving ? "Saving..." : "Save Settings"}
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Settings Form */}
        <Card className="border-violet-200">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-violet-900">
              <Clock className="h-5 w-5" />
              Working Hours & Policies
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="workingHoursStart">Start Time</Label>
                  <Input
                    id="workingHoursStart"
                    type="time"
                    value={formData.workingHoursStart}
                    onChange={(e) =>
                      setFormData((prev) => ({
                        ...prev,
                        workingHoursStart: e.target.value,
                        // Keep the reporting time in sync with the start time (still editable below).
                        reportingTime: e.target.value,
                      }))
                    }
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="workingHoursEnd">End Time</Label>
                  <Input
                    id="workingHoursEnd"
                    type="time"
                    value={formData.workingHoursEnd}
                    onChange={(e) => setFormData((prev) => ({ ...prev, workingHoursEnd: e.target.value }))}
                    required
                  />
                </div>
              </div>

              {/* Attendance Policy */}
              <div className="space-y-4">
                <h4 className="font-medium text-violet-900">Attendance Policy</h4>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="reportingTime">Official Reporting Time</Label>
                    <Input
                      id="reportingTime"
                      type="time"
                      value={formData.reportingTime}
                      onChange={(e) => setFormData((prev) => ({ ...prev, reportingTime: e.target.value }))}
                    />
                    <p className="text-xs text-muted-foreground">
                      Follows the start time by default; edit to measure lateness from a different time.
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="graceMinutes">Grace Period (minutes)</Label>
                    <Input
                      id="graceMinutes"
                      type="number"
                      min={0}
                      value={formData.graceMinutes}
                      onChange={(e) =>
                        setFormData((prev) => ({ ...prev, graceMinutes: Number.parseInt(e.target.value) || 0 }))
                      }
                    />
                    <p className="text-xs text-muted-foreground">No deduction until this many minutes late.</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="halfDayThresholdMinutes">Half-Day Threshold (minutes late)</Label>
                    <Input
                      id="halfDayThresholdMinutes"
                      type="number"
                      min={0}
                      value={formData.halfDayThresholdMinutes}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          halfDayThresholdMinutes: Number.parseInt(e.target.value) || 0,
                        }))
                      }
                    />
                    <p className="text-xs text-muted-foreground">Late beyond this is treated as a half-day.</p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="halfDayDeductionFraction">Half-Day Deduction (%)</Label>
                    <Input
                      id="halfDayDeductionFraction"
                      type="number"
                      min={0}
                      max={100}
                      value={Math.round(formData.halfDayDeductionFraction * 100)}
                      onChange={(e) =>
                        setFormData((prev) => ({
                          ...prev,
                          halfDayDeductionFraction: Math.min(1, Math.max(0, (Number.parseInt(e.target.value) || 0) / 100)),
                        }))
                      }
                    />
                    <p className="text-xs text-muted-foreground">Portion of a day's pay deducted for a half-day.</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Late deduction is <span className="font-medium">proportional</span> — each late minute (after grace)
                  deducts that fraction of the day's pay. An approved late request waives the deduction.
                </p>
              </div>

              <Separator />

              <div className="space-y-4">
                <h4 className="font-medium text-violet-900">Leave &amp; Late Rules</h4>
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label htmlFor="unpaidLeaveDeductsFullDay">Unpaid Leave Deducts Full Day</Label>
                    <p className="text-sm text-muted-foreground">Treat approved unpaid leave like an absence.</p>
                  </div>
                  <Switch
                    id="unpaidLeaveDeductsFullDay"
                    checked={formData.unpaidLeaveDeductsFullDay}
                    onCheckedChange={(checked) =>
                      setFormData((prev) => ({ ...prev, unpaidLeaveDeductsFullDay: checked }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label htmlFor="approvedLateWaivesDeduction">Approved Late Waives Deduction</Label>
                    <p className="text-sm text-muted-foreground">
                      An approved late request cancels that day's late deduction.
                    </p>
                  </div>
                  <Switch
                    id="approvedLateWaivesDeduction"
                    checked={formData.approvedLateWaivesDeduction}
                    onCheckedChange={(checked) =>
                      setFormData((prev) => ({ ...prev, approvedLateWaivesDeduction: checked }))
                    }
                  />
                </div>
              </div>

              <Separator />

              <div className="space-y-4">
                <h4 className="font-medium text-violet-900">Automatic Deductions</h4>

                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label htmlFor="autoDeductLateArrival">Late Arrival Deductions</Label>
                    <p className="text-sm text-muted-foreground">
                      Automatically deduct salary for unapproved late arrivals
                    </p>
                  </div>
                  <Switch
                    id="autoDeductLateArrival"
                    checked={formData.autoDeductLateArrival}
                    onCheckedChange={(checked) => setFormData((prev) => ({ ...prev, autoDeductLateArrival: checked }))}
                  />
                </div>

                <div className="flex items-center justify-between">
                  <div className="space-y-1">
                    <Label htmlFor="autoDeductLeave">Leave Deductions</Label>
                    <p className="text-sm text-muted-foreground">
                      Automatically deduct salary for uninformed and weekend-adjacent leaves
                    </p>
                  </div>
                  <Switch
                    id="autoDeductLeave"
                    checked={formData.autoDeductLeave}
                    onCheckedChange={(checked) => setFormData((prev) => ({ ...prev, autoDeductLeave: checked }))}
                  />
                </div>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Preview & Information */}
        <div className="space-y-6">
          {/* Working Schedule */}
          <Card className="border-violet-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-violet-900">
                <Calendar className="h-5 w-5" />
                Working Schedule
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <div className="font-medium text-violet-900">Working Days</div>
                  <div className="text-muted-foreground">Monday - Saturday</div>
                </div>
                <div>
                  <div className="font-medium text-violet-900">Off Day</div>
                  <div className="text-muted-foreground">Sunday</div>
                </div>
                <div>
                  <div className="font-medium text-violet-900">Working Hours</div>
                  <div className="text-muted-foreground">
                    {formData.workingHoursStart} - {formData.workingHoursEnd}
                  </div>
                </div>
                <div>
                  <div className="font-medium text-violet-900">Daily Hours</div>
                  <div className="text-muted-foreground">{dailyWorkingHours.toFixed(1)} hours</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Salary Deduction Rules — reflects the live configured policy above */}
          <Card className="border-red-200 bg-red-50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-red-900">
                <AlertTriangle className="h-5 w-5" />
                Salary Deduction Rules
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="space-y-2">
                <div className="font-medium text-red-900">Late Arrival Policy:</div>
                <ul className="space-y-1 text-red-800 list-disc list-inside ml-2">
                  <li>Reporting time: {formData.reportingTime}</li>
                  <li>
                    Grace period:{" "}
                    {formData.graceMinutes > 0 ? `${formData.graceMinutes} minutes` : "none"}
                  </li>
                  <li>
                    Proportional deduction — each late minute (after grace) deducts that fraction of
                    the day's pay
                  </li>
                  <li>
                    Late beyond {formData.halfDayThresholdMinutes} minutes → half-day (
                    {Math.round(formData.halfDayDeductionFraction * 100)}% of the day's pay)
                  </li>
                  <li>
                    {formData.approvedLateWaivesDeduction
                      ? "An approved late request waives the deduction"
                      : "Approved late requests do not waive the deduction"}
                  </li>
                </ul>
              </div>

              <Separator className="bg-red-200" />

              <div className="space-y-2">
                <div className="font-medium text-red-900">Leave Policy:</div>
                <ul className="space-y-1 text-red-800 list-disc list-inside ml-2">
                  <li>Approved paid leave: no deduction</li>
                  <li>
                    {formData.unpaidLeaveDeductsFullDay
                      ? "Unpaid leave: full day deducted"
                      : "Unpaid leave: no deduction"}
                  </li>
                  <li>Absent / rejected leave: full day deducted</li>
                  <li>An absence next to a Sunday also deducts that Sunday</li>
                </ul>
              </div>
            </CardContent>
          </Card>

          {/* Monthly Working Days */}
          <Card className="border-violet-200">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-violet-900">
                <Calendar className="h-5 w-5" />
                Upcoming Months
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {upcomingMonths.map((month, index) => (
                  <div key={`${month.year}-${month.month}`} className="flex justify-between items-center">
                    <div>
                      <div className="font-medium">
                        {month.monthName} {month.year}
                        {index === 0 && (
                          <Badge variant="secondary" className="ml-2 text-xs">
                            Current
                          </Badge>
                        )}
                      </div>
                      <div className="text-sm text-muted-foreground">{month.totalDays} total days</div>
                    </div>
                    <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200">
                      {month.workingDays} working days
                    </Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Salary Calculation Example */}
          <Card className="border-green-200 bg-green-50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-green-900">
                <DollarSign className="h-5 w-5" />
                Calculation Example
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="text-sm">
                <div className="font-medium text-green-900 mb-2">
                  For ₹{exampleSalary.toLocaleString()} salary in {currentMonth.monthName}:
                </div>
                <div className="space-y-1 text-green-800">
                  <div>• Working Days: {currentMonth.workingDays}</div>
                  <div>• Total Hours: {(currentMonth.workingDays * dailyWorkingHours).toFixed(1)}</div>
                  <div>• Daily Rate: ₹{exampleRates.dailyRate.toFixed(2)}</div>
                  <div>• Hourly Rate: ₹{exampleRates.hourlyRate.toFixed(2)}</div>
                </div>
              </div>

              <div className="pt-2 border-t border-green-200">
                <div className="text-sm text-green-800">
                  <div className="font-medium mb-1">Deduction Examples:</div>
                  <div>• 1 hour late = ₹{exampleRates.hourlyRate.toFixed(2)} deduction</div>
                  <div>
                    • Half-day = ₹{(exampleRates.dailyRate * formData.halfDayDeductionFraction).toFixed(2)} deduction
                  </div>
                  <div>• 1 absent day = ₹{exampleRates.dailyRate.toFixed(2)} deduction</div>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Current Policies Summary */}
          <Card className="border-orange-200 bg-orange-50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-orange-900">
                <Settings className="h-5 w-5" />
                Current Policies
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span>Reporting Time:</span>
                <Badge variant="outline" className="bg-violet-100 text-violet-800 border-violet-200">
                  {formData.reportingTime}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Late Grace Period:</span>
                <Badge variant="outline" className="bg-violet-100 text-violet-800 border-violet-200">
                  {formData.graceMinutes} minutes
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Auto Late Deduction:</span>
                <Badge variant={formData.autoDeductLateArrival ? "default" : "secondary"}>
                  {formData.autoDeductLateArrival ? "Enabled" : "Disabled"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Auto Leave Deduction:</span>
                <Badge variant={formData.autoDeductLeave ? "default" : "secondary"}>
                  {formData.autoDeductLeave ? "Enabled" : "Disabled"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Overtime Pay:</span>
                <Badge variant="secondary">Disabled</Badge>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Last Updated Info */}
      {settings && (
        <Card className="border-gray-200">
          <CardContent className="pt-6">
            <div className="text-sm text-muted-foreground">
              Last updated: {new Date(settings.updatedAt).toLocaleString()}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
