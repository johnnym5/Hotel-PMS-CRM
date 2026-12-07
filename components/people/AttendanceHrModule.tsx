'use client';

import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Clock, Plus, UserCheck } from 'lucide-react';
import { useOperations } from '@/context/OperationsContext';
import {
  fetchPeopleAndFacilityData,
  getBankSettings,
  savePerformanceReview,
  saveShiftTask,
  toggleAttendance,
} from '@/lib/db';
import { isReadOnlyRole } from '@/lib/rbac';
import { AttendanceLog, HrProfile, PerformanceReview, ShiftTask, StaffUser } from '@/lib/types';

export function AttendanceHrModule({ mode }: { mode: 'attendance' | 'hr' }) {
  const { currentUser, isSandbox } = useOperations();
  const [attendance, setAttendance] = useState<AttendanceLog[]>([]);
  const [tasks, setTasks] = useState<ShiftTask[]>([]);
  const [hrProfiles, setHrProfiles] = useState<HrProfile[]>([]);
  const [reviews, setReviews] = useState<PerformanceReview[]>([]);
  const [users, setUsers] = useState<StaffUser[]>([]);

  // Shift task form
  const [taskTitle, setTaskTitle] = useState('');
  const [taskNotes, setTaskNotes] = useState('');
  const [assignedTo, setAssignedTo] = useState('anyone_on_shift');
  const [deadline, setDeadline] = useState('');

  // Review form
  const [reviewStaffId, setReviewStaffId] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');

  const readOnly = currentUser ? isReadOnlyRole(currentUser.role) : true;
  const isManager =
    currentUser?.role === 'super_admin' ||
    currentUser?.role === 'hotel_manager' ||
    currentUser?.role === 'lounge_manager';

  const load = async () => {
    const data = await fetchPeopleAndFacilityData(isSandbox);
    setAttendance(data.attendance);
    setTasks(data.tasks);
    setHrProfiles(data.hrProfiles);
    setReviews(data.reviews);
    setUsers(data.users);
    if (!reviewStaffId && data.users[0]) setReviewStaffId(data.users[0].id);
  };

  useEffect(() => {
    load();
  }, [isSandbox]);

  const activeShift = attendance.find((a) => a.staffId === currentUser?.id && !a.clockOut);

  const handleClockToggle = async () => {
    if (!currentUser || readOnly) return;
    if (!activeShift) {
      const settings = await getBankSettings(isSandbox);
      if (settings.allowedPremisesIp) {
        try {
          const res = await fetch('https://api.ipify.org?format=json');
          const data = (await res.json()) as { ip?: string };
          if (data.ip !== settings.allowedPremisesIp) {
            window.alert(
              `Clock-In blocked: You must be on the premises network (${settings.allowedPremisesIp}). Your IP: ${data.ip ?? 'unknown'}`
            );
            return;
          }
        } catch {
          window.alert('Could not verify premises network IP.');
          return;
        }
      }
    }
    await toggleAttendance(currentUser, isSandbox);
    await load();
  };

  const handleAddTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || readOnly || !taskTitle.trim()) return;
    const assigneeName =
      assignedTo === 'anyone_on_shift'
        ? 'Anyone on Shift'
        : users.find((u) => u.id === assignedTo)?.name ?? 'Staff';

    await saveShiftTask(
      {
        id: `tsk_${Date.now()}`,
        department: currentUser.department,
        title: taskTitle.trim(),
        notes: taskNotes.trim() || undefined,
        createdBy: currentUser.id,
        createdByName: currentUser.name,
        assignedTo,
        assignedToName: assigneeName,
        deadline: deadline.trim() || undefined,
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
      isSandbox
    );
    setTaskTitle('');
    setTaskNotes('');
    setDeadline('');
    await load();
  };

  const handleCompleteTask = async (task: ShiftTask) => {
    if (readOnly) return;
    await saveShiftTask(
      { ...task, status: task.status === 'pending' ? 'completed' : 'pending' },
      isSandbox
    );
    await load();
  };

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || readOnly || !reviewStaffId || !reviewNotes.trim()) return;
    await savePerformanceReview(
      {
        id: `rev_${Date.now()}`,
        staffId: reviewStaffId,
        reviewerName: currentUser.name,
        punctuality: 5,
        service: 5,
        cashAccuracy: 5,
        notes: reviewNotes.trim(),
        createdAt: new Date().toISOString(),
      },
      isSandbox
    );
    setReviewNotes('');
    await load();
  };

  if (mode === 'hr') {
    return (
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-bold tracking-tight">HR Directory & Performance Reviews</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Employee records, guarantors, salary structures, and supervisor reviews.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {users.map((u, idx) => {
            const hr = hrProfiles.find((h) => h.staffId === u.id);
            return (
              <motion.div
                key={u.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: idx * 0.03 }}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold">{u.name}</h3>
                    <p className="text-xs text-slate-500 capitalize">
                      {u.role.replace('_', ' ')} • {u.department}
                    </p>
                  </div>
                  <UserCheck className="h-4 w-4 text-emerald-600" />
                </div>
                {hr ? (
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p>Salary: <strong>{hr.salaryStructure}</strong></p>
                    <p>Emergency: {hr.emergencyContact}</p>
                    <p>Guarantor: {hr.guarantorName} ({hr.guarantorPhone})</p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 pt-2 border-t border-slate-100 dark:border-slate-800">
                    HR file pending completion.
                  </p>
                )}
              </motion.div>
            );
          })}
        </div>

        {!readOnly && (
          <form
            onSubmit={handleAddReview}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap gap-2"
          >
            <select
              value={reviewStaffId}
              onChange={(e) => setReviewStaffId(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              required
              value={reviewNotes}
              onChange={(e) => setReviewNotes(e.target.value)}
              placeholder="Supervisor performance review note..."
              className="flex-1 min-w-[200px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
            >
              Log Review
            </button>
          </form>
        )}

        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800">
          {reviews.map((r) => (
            <div key={r.id} className="px-4 py-3 text-xs">
              <p className="font-semibold">{r.notes}</p>
              <p className="text-[11px] text-slate-400">
                By {r.reviewerName} • {new Date(r.createdAt).toLocaleDateString()}
              </p>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Clock-In / Clock-Out */}
      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 flex items-center justify-center">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-base font-bold">Shift Attendance</h2>
            <p className="text-xs text-slate-500">
              {activeShift
                ? `Clocked in since ${new Date(activeShift.clockIn).toLocaleTimeString()}`
                : 'Currently clocked out'}
            </p>
          </div>
        </div>
        {!readOnly && (
          <button
            type="button"
            onClick={handleClockToggle}
            className={`px-4 py-2 rounded-lg text-xs font-semibold text-white transition ${
              activeShift ? 'bg-rose-600 hover:bg-rose-700' : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {activeShift ? 'Clock Out' : 'Clock In Now'}
          </button>
        )}
      </div>

      {/* Shift Handover Notes & Tasks */}
      <div className="space-y-4">
        <div>
          <h3 className="text-base font-bold">Shift Handover Notes & Tasks</h3>
          <p className="text-xs text-slate-500">
            Drop pending tasks for incoming staff or assign to a specific team member.
          </p>
        </div>

        {!readOnly && (
          <form
            onSubmit={handleAddTask}
            className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5"
          >
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Task or handover note *"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <select
              value={assignedTo}
              onChange={(e) => setAssignedTo(e.target.value)}
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="anyone_on_shift">Anyone on Shift</option>
              {isManager &&
                users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
            <input
              type="text"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              placeholder="Schedule / Deadline (e.g. 18:00)"
              className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" />
              Drop Task
            </button>
          </form>
        )}

        <div className="space-y-2">
          {tasks.map((t, idx) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, delay: idx * 0.03 }}
              className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
            >
              <div>
                <p
                  className={`text-xs font-semibold ${
                    t.status === 'completed' ? 'line-through text-slate-400' : ''
                  }`}
                >
                  {t.title}
                </p>
                <p className="text-[11px] text-slate-500">
                  Dropped by <strong>{t.createdByName}</strong> • For:{' '}
                  <strong>{t.assignedToName}</strong>
                  {t.deadline ? ` • Due: ${t.deadline}` : ''}
                </p>
              </div>
              {!readOnly && (
                <button
                  type="button"
                  onClick={() => handleCompleteTask(t)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold ${
                    t.status === 'completed'
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {t.status === 'completed' ? 'Done' : 'Mark Done'}
                </button>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  );
}
