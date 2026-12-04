
import React from "react";
import { Link, useSearchParams } from "react-router-dom";

import {
  Users,
  CalendarCheck,
  CalendarDays,
  ArrowRight,
  RefreshCw,
  FileText,
  AlertCircle,
  ShieldAlert,
  Award,
  Stethoscope,
} from "lucide-react";

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import {
  useGetPersonnelDashboardQuery,
} from "@/redux/api/dashboardApi";

import {
  useGetPersonnelBatchesQuery,
} from "@/redux/api/personnelApi";

// --------------------------------------------------
// Date helpers
// --------------------------------------------------

const formatDateForUrl = (date) => {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
};

// Today's date
const getTodayDate = () => {
  return formatDateForUrl(new Date());
};

// Current month's first and last date
const getCurrentMonthRange = () => {
  const now = new Date();

  const year = now.getFullYear();
  const month = now.getMonth();

  const fromDate = new Date(year, month, 1);
  const toDate = new Date(year, month + 1, 0);

  return {
    from_date: formatDateForUrl(fromDate),
    to_date: formatDateForUrl(toDate),
  };
};

// Format MySQL DATE strings without timezone conversion.
const formatDate = (value) => {
  if (!value) return "-";

  const [year, month, day] = String(value)
    .slice(0, 10)
    .split("-")
    .map(Number);

  if (!year || !month || !day) return "-";

  return new Date(year, month - 1, day).toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatDateRange = (fromDate, toDate) => {
  if (!fromDate) return "-";

  const from = formatDate(fromDate);
  const to = formatDate(toDate);

  return String(fromDate).slice(0, 10) === String(toDate).slice(0, 10)
    ? from
    : `${from} – ${to}`;
};

const formatTime12Hour = (time) => {
  if (!time) return "-";

  const [hours, minutes] = String(time).slice(0, 5).split(":");

  const date = new Date();
  date.setHours(Number(hours), Number(minutes), 0, 0);

  return date.toLocaleTimeString("en-IN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

// --------------------------------------------------
// Statistic Card
// --------------------------------------------------

const StatCard = ({
  title,
  value,
  description,
  icon: Icon,
  iconClass,
  to,
}) => {
  const content = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-600 transition-colors group-hover:text-green-700">
          {title}
        </p>

        <p className="mt-2 text-3xl font-bold tracking-tight text-gray-800 transition-colors group-hover:text-green-700">
          {Number(value || 0).toLocaleString("en-IN")}
        </p>

        <p className="mt-1 text-xs text-gray-500 transition-colors group-hover:text-green-600">
          {description}
        </p>
      </div>

      <div
        className={`shrink-0 rounded-xl p-3 transition-colors group-hover:bg-green-100 group-hover:text-green-700 ${iconClass}`}
      >
        <Icon size={22} />
      </div>
    </div>
  );

  const cardClass =
    "group block rounded-xl border border-gray-200 bg-white p-4 shadow-sm transition-all duration-200 hover:border-green-500 hover:bg-green-50/50 hover:shadow-md hover:shadow-green-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-green-500 sm:p-5";

  return to ? (
    <Link to={to} className={cardClass}>
      {content}
    </Link>
  ) : (
    <div className={cardClass}>
      {content}
    </div>
  );
};

// --------------------------------------------------
// Section Header
// --------------------------------------------------

const SectionHeader = ({
  title,
  description,
  to,
  linkText = "View all",
}) => (
  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-gray-100 px-4 py-4 sm:px-5">
    <div className="min-w-0">
      <h2 className="truncate text-sm font-semibold text-gray-800 sm:text-base">
        {title}
      </h2>

      {description && (
        <p className="mt-1 text-xs text-gray-500">
          {description}
        </p>
      )}
    </div>

    {to && (
      <Link
        to={to}
        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700"
      >
        {linkText}
        <ArrowRight size={14} />
      </Link>
    )}
  </div>
);

// --------------------------------------------------
// Empty State
// --------------------------------------------------

const EmptyState = ({ message }) => (
  <div className="px-4 py-10 text-center">
    <FileText size={28} className="mx-auto mb-2 text-gray-300" />
    <p className="text-sm text-gray-500">{message}</p>
  </div>
);

// --------------------------------------------------
// Dashboard
// --------------------------------------------------

export default function Dashboard() {
  // ---------------- Batch filter ----------------

  const [searchParams, setSearchParams] = useSearchParams();

  const selectedBatch = searchParams.get("batch") || "";

  const handleBatchChange = (value) => {
    const nextParams = new URLSearchParams(searchParams);

    if (value) {
      nextParams.set("batch", value);
    } else {
      nextParams.delete("batch");
    }

    setSearchParams(nextParams, { replace: true });
  };

  // ---------------- Today's Leave URL ----------------

  const today = getTodayDate();

  const leaveTodayParams = new URLSearchParams();

  leaveTodayParams.set("from_date", today);
  leaveTodayParams.set("to_date", today);

  if (selectedBatch) {
    leaveTodayParams.set("batch_no", selectedBatch);
  }

  const leaveTodayUrl = `/leave?${leaveTodayParams.toString()}`;

  // ---------------- Current Month URLs ----------------

  const monthRange = getCurrentMonthRange();

  const getMonthlyUrl = (path) => {
    const params = new URLSearchParams();

    params.set("from_date", monthRange.from_date);
    params.set("to_date", monthRange.to_date);

    if (selectedBatch) {
      params.set("batch_no", selectedBatch);
    }

    return `${path}?${params.toString()}`;
  };

  const monthlyLeaveUrl = getMonthlyUrl("/leave");
  const monthlyRewardUrl = getMonthlyUrl("/reward");
  const monthlyPunishmentUrl = getMonthlyUrl("/punishment");
  const monthlyMedicalUrl = getMonthlyUrl("/medical-leave");

  // ---------------- Batch API ----------------

  const {
    data: batchResponse,
    isLoading: batchesLoading,
    isError: batchesError,
  } = useGetPersonnelBatchesQuery();

  const batches = batchResponse?.data || [];

  const getBatchNo = (batch) =>
    batch !== null && typeof batch === "object"
      ? batch.batch_no
      : batch;

  const batchKnown =
    !selectedBatch ||
    batches.some(
      (batch) => String(getBatchNo(batch)) === selectedBatch
    );

  // ---------------- Dashboard API ----------------

  const {
    data: response,
    isLoading,
    isFetching,
    isError,
    error,
    refetch,
  } = useGetPersonnelDashboardQuery({
    batch: selectedBatch,
  });

  const dashboard = response?.data || {};
  const statistics = dashboard.statistics || {};
  const todayLeaves = dashboard.todayLeaves || [];

  // ---------------- Loading ----------------

  if (isLoading) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-gray-50">
        <div className="flex items-center gap-3 text-sm text-gray-500">
          <RefreshCw size={17} className="animate-spin" />
          Loading dashboard...
        </div>
      </div>
    );
  }

  // ---------------- Error ----------------

  if (isError) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-gray-50 p-4">
        <div className="w-full max-w-md rounded-xl border border-red-100 bg-white p-6 text-center shadow-sm">
          <AlertCircle
            size={30}
            className="mx-auto mb-3 text-red-500"
          />

          <h2 className="font-semibold text-gray-800">
            Unable to load
          </h2>

          <p className="mt-2 text-sm text-gray-500">
            {error?.data?.message ||
              "Please check your connection and try again."}
          </p>

          <div className="mt-4 flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => refetch()}
              className="cursor-pointer rounded-lg bg-red-500 px-4 py-2 text-sm font-medium text-white hover:bg-red-600"
            >
              Try again
            </button>

            {selectedBatch && (
              <button
                type="button"
                onClick={() => handleBatchChange("")}
                className="cursor-pointer rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
              >
                Show all batches
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------------- Render ----------------

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-gray-50 p-3 sm:p-4 lg:overflow-hidden lg:p-6">
      <div className="flex w-full flex-1 flex-col gap-5 lg:min-h-0 lg:overflow-hidden">

        {/* Page heading */}

        <div className="flex shrink-0 flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-800 sm:text-2xl">
              Dashboard
            </h1>

            <p className="mt-1 text-sm text-gray-500">
              {selectedBatch
                ? `Showing records for Batch ${selectedBatch}.`
                : "Overview of personnel records and monthly activities."}
            </p>
          </div>

          {/* Batch filter */}

          <div className="w-full sm:w-[220px]">
            <label className="mb-1 block text-[11px] font-medium text-gray-700">
              Filter by Batch
            </label>

            <Select
              value={selectedBatch || "all"}
              onValueChange={(value) =>
                handleBatchChange(value === "all" ? "" : value)
              }
              disabled={batchesLoading}
            >
              <SelectTrigger className="!h-10 min-h-10 w-full rounded-lg border bg-white px-3 text-sm">
                <SelectValue
                  placeholder={
                    batchesLoading ? "Loading batches..." : "All Batches"
                  }
                />
              </SelectTrigger>

              <SelectContent
                position="popper"
                side="bottom"
                sideOffset={4}
                className="w-[var(--radix-select-trigger-width)]"
              >
                <SelectItem value="all">
                  All Batches
                </SelectItem>

                {!batchKnown && (
                  <SelectItem value={selectedBatch}>
                    Batch {selectedBatch}
                  </SelectItem>
                )}

                {batches.map((batch) => {
                  const batchNo = getBatchNo(batch);

                  if (batchNo == null) return null;

                  const count =
                    typeof batch === "object"
                      ? batch.personnel_count
                      : null;

                  return (
                    <SelectItem
                      key={String(batchNo)}
                      value={String(batchNo)}
                    >
                      {batchNo}
                      {count != null ? ` (${count})` : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>

            {batchesError && (
              <p className="mt-1 text-[11px] text-red-500">
                Unable to load batches.
              </p>
            )}
          </div>
        </div>

        {/* Six statistic cards */}

        <section
          className={`grid shrink-0 grid-cols-1 gap-3 transition-opacity sm:grid-cols-2 xl:grid-cols-3 ${
            isFetching ? "opacity-60" : ""
          }`}
        >
          {/* Total Personnel -> Database */}

          <StatCard
            title="Total Personnel"
            value={statistics.totalPersonnel}
            description="View all personnel records"
            icon={Users}
            iconClass="bg-blue-50 text-blue-600"
            to="/database"
          />

          {/* On Leave Today -> Leave Management */}

          <StatCard
            title="On Leave Today"
            value={statistics.onLeaveToday}
            description="View personnel on leave today"
            icon={CalendarCheck}
            iconClass="bg-orange-50 text-orange-600"
            to={leaveTodayUrl}
          />

          {/* This Month Leaves */}

          <StatCard
            title="This Month Leaves"
            value={statistics.monthlyLeaveRecords}
            description="View this month's leave records"
            icon={CalendarDays}
            iconClass="bg-green-50 text-green-600"
            to={monthlyLeaveUrl}
          />

          {/* This Month Punishments */}

          <StatCard
            title="This Month Punishments"
            value={statistics.monthlyPunishments}
            description="View this month's punishments"
            icon={ShieldAlert}
            iconClass="bg-red-50 text-red-600"
            to={monthlyPunishmentUrl}
          />

          {/* This Month Rewards */}

          <StatCard
            title="This Month Rewards"
            value={statistics.monthlyRewards}
            description="View this month's rewards"
            icon={Award}
            iconClass="bg-purple-50 text-purple-600"
            to={monthlyRewardUrl}
          />

          {/* This Month Medical */}

          <StatCard
            title="This Month Medical"
            value={statistics.monthlyMedical}
            description="View this month's medical records"
            icon={Stethoscope}
            iconClass="bg-teal-50 text-teal-600"
            to={monthlyMedicalUrl}
          />
        </section>

        {/* Today's Leaves table */}

        <section
          className={`flex h-[420px] shrink-0 flex-col overflow-hidden transition-opacity lg:h-auto lg:min-h-0 lg:flex-1 lg:shrink ${
            isFetching ? "opacity-60" : ""
          }`}
        >
          <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">

            <SectionHeader
              title="Today's Leaves"
              description={
                selectedBatch
                  ? `Batch ${selectedBatch} personnel currently on leave today`
                  : "All Batches Personnel currently on leave today"
              }
              to={leaveTodayUrl}
            />

            {/* Scrollable table */}

            <div className="min-h-0 flex-1 overflow-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead className="sticky top-0 z-10 bg-gray-50 text-[11px] uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-4 py-3 font-semibold sm:px-5">
                      Name
                    </th>

                    <th className="px-4 py-3 font-semibold">
                      WBP ID
                    </th>

                    <th className="px-4 py-3 font-semibold">
                      Leave Period
                    </th>

                    <th className="px-4 py-3 font-semibold">
                      Remarks
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-gray-100">
                  {todayLeaves.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        <EmptyState
                          message={
                            selectedBatch
                              ? `No personnel from Batch ${selectedBatch} are on leave today.`
                              : "No personnel are on leave today."
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    todayLeaves.map((leave) => (
                      <tr
                        key={leave.leave_id}
                        className="transition hover:bg-gray-50"
                      >
                        <td className="px-4 py-3 sm:px-5">
                          <div className="min-w-0 overflow-hidden">
                            <div className="flex min-w-0 items-center gap-1.5">
                              <p
                                className="min-w-0 truncate text-sm font-medium text-gray-800"
                                title={leave.name || "-"}
                              >
                                {leave.name || "-"}
                              </p>

                              {Number(leave.punishment_count) > 2 && (
                                <span
                                  title={`${leave.punishment_count} punishment records`}
                                  className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-red-100 text-red-700"
                                >
                                  <ShieldAlert
                                    size={17}
                                    strokeWidth={2.5}
                                  />
                                </span>
                              )}
                            </div>

                            <p
                              className="truncate text-[11px] text-gray-400"
                              title={`PTS: ${leave.pts_chest_no || "-"}`}
                            >
                              PTS: {leave.pts_chest_no || "-"}
                            </p>
                          </div>
                        </td>

                        <td
                          className="px-4 py-3 text-sm text-gray-600"
                          title={leave.wbp_id || "-"}
                        >
                          {leave.wbp_id || "-"}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3 text-xs text-gray-600">
                          {formatDateRange(
                            leave.from_date,
                            leave.to_date
                          )}

                          {(leave.from_time || leave.to_time) && (
                            <p className="mt-1 text-[11px] text-gray-400">
                              {formatTime12Hour(leave.from_time)} to{" "}
                              {formatTime12Hour(leave.to_time)}
                            </p>
                          )}
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className="inline-block max-w-[350px] whitespace-normal break-words rounded-md bg-orange-50 px-2.5 py-1.5 text-xs font-medium leading-5 text-orange-700"
                            title={leave.remarks || "-"}
                          >
                            {leave.remarks
                              ? leave.remarks.length > 100
                                ? `${leave.remarks.slice(0, 100)}...`
                                : leave.remarks
                              : "-"}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
