

import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import VirtualList from "../components/common/VirtualList";
import {
  Search,
  CalendarDays,
  MapPin,
  Building2,
  Plus,
  X,
  Pencil,
  Clock,
  FileText,
  ChevronRight,
  UserRound,
  RotateCcw,
  ShieldAlert,
  FileSpreadsheet,
  Layers,
  Users,
} from "lucide-react";

import { dashboardApi } from "@/redux/api/dashboardApi";

import {
  useLazyGetPersonnelByIdQuery,
  useGetPersonnelBatchesQuery,
} from "@/redux/api/personnelApi";
import {
  useAddBulkLeavesMutation,
  useAddLeaveMutation,
  useDeleteLeaveMutation,
  useLazyExportPersonnelLeavesExcelQuery,
  useLazyGetAllLeavesQuery,
  useUpdateLeaveMutation,
} from "@/redux/api/leaveApi";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import DeleteAlertModal from "@/components/Modal/DeleteAlertModal";
import BulkAddModal from "@/components/Modal/BulkAddModal";

import usePersonnelList from "@/hooks/usePersonnelList";
import usePersonRecords from "@/hooks/usePersonRecords";
import useLockBodyScroll from "@/hooks/useLockBodyScroll";

import {
  getRecord,
  formatDate,
} from "@/utils/recordHelpers";

const emptyLeaveForm = {
  from_date: "",
  to_date: "",
  from_time_period: "AM",
  to_time_period: "PM",
  remarks: "",
};

// --------------------------------------------------
// Main page
// --------------------------------------------------

export default function LeaveManagement() {
  const dispatch = useDispatch();

  // ---------------- Batch filter ----------------
  const [searchParams, setSearchParams] = useSearchParams();
  const [selectedBatch, setSelectedBatch] = useState(
    () => searchParams.get("batch_no") || ""
  );

  // Keep the selected batch in the URL so it survives refresh/share.
  useEffect(() => {
    const nextParams = new URLSearchParams(searchParams);

    if (selectedBatch) {
      nextParams.set("batch_no", selectedBatch);
    } else {
      nextParams.delete("batch_no");
    }

    if (nextParams.toString() !== searchParams.toString()) {
      setSearchParams(nextParams, { replace: true });
    }
  }, [selectedBatch, searchParams, setSearchParams]);

  const {
    data: batchResponse,
    isLoading: batchesLoading,
    isError: batchesError,
  } = useGetPersonnelBatchesQuery();

  const batches = batchResponse?.data || [];

  // ---------------- Personnel list ----------------

  const {
    search,
    setSearch,
    fromDate: leaveFromDate,
    setFromDate: setLeaveFromDate,
    toDate: leaveToDate,
    setToDate: setLeaveToDate,
    dateError,
    rangeLabel,
    hasFilters,
    clearFilters,
    personnel,
    hasMore: personnelHasMore,
    loadingMore: personnelLoadingMore,
    loadError: personnelLoadError,
    loadPage: loadPersonnelPage,
    retry: retryPersonnel,
  } = usePersonnelList({
    fromParam: "from_date",
    toParam: "to_date",
    batchNo: selectedBatch,
  });

  // ---------------- Selected personnel ----------------

  const [selectedPerson, setSelectedPerson] = useState(null);

  // ---------------- Bulk leave ----------------

  const [showBulkModal, setShowBulkModal] = useState(false);
  const [notice, setNotice] = useState("");

  // Hide the success message after a few seconds.
  useEffect(() => {
    if (!notice) return;

    const timer = setTimeout(() => setNotice(""), 5000);

    return () => clearTimeout(timer);
  }, [notice]);

  // ---------------- Leave form ----------------

  const [form, setForm] = useState(emptyLeaveForm);
  const [formError, setFormError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [editingLeaveId, setEditingLeaveId] = useState(null);
  const [deleteModal, setDeleteModal] = useState({
    open: false,
    leaveId: null,
  });

  // ---------------- RTK Query hooks ----------------

  const [triggerPerson] = useLazyGetPersonnelByIdQuery();
  const [triggerLeaves] = useLazyGetAllLeavesQuery();

  const [
    exportPersonnelLeavesExcel,
    { isFetching: isExportingExcel },
  ] = useLazyExportPersonnelLeavesExcelQuery();
const [addBulkLeaves] =
    useAddBulkLeavesMutation();
  const [addLeave, { isLoading: isAddingLeave }] =
    useAddLeaveMutation();

  const [updateLeave, { isLoading: isUpdatingLeave }] =
    useUpdateLeaveMutation();

  const [deleteLeave, { isLoading: isDeletingLeave }] =
    useDeleteLeaveMutation();

  // ---------------- Leave history ----------------

  const {
    records: leaveRecords,
    loading: leaveLoading,
    error: leaveError,
    load: loadPersonLeaves,
    reset: resetLeaves,
  } = usePersonRecords(triggerLeaves, "leave");

  // Lock background scrolling while the side panel is open.
  useLockBodyScroll(Boolean(selectedPerson));

  // --------------------------------------------------
  // Bulk leave saved
  // --------------------------------------------------

  const handleBulkSaved = async (result) => {
    setShowBulkModal(false);
    setNotice(result?.message || "Leave added successfully.");

    await loadPersonnelPage({ reset: true });

    dispatch(dashboardApi.util.invalidateTags(["Dashboard"]));
  };

  // --------------------------------------------------
  // Open / close leave management panel
  // --------------------------------------------------

  const openManageLeave = async (person) => {
    setSelectedPerson(person);

    setShowForm(false);
    setEditingLeaveId(null);

    setForm(emptyLeaveForm);
    setFormError("");
    resetLeaves();

    try {
      const [personResponse] = await Promise.all([
        triggerPerson(person.personnel_id, false).unwrap(),
        loadPersonLeaves(person.personnel_id),
      ]);

      const fullPerson = getRecord(personResponse);

      if (fullPerson?.personnel_id) {
        setSelectedPerson(fullPerson);
      }
    } catch (error) {
      console.error("Unable to load personnel details:", error);
    }
  };

  const closeManagePanel = () => {
    setSelectedPerson(null);
    setShowForm(false);
    setEditingLeaveId(null);
    setForm(emptyLeaveForm);
    setFormError("");
    resetLeaves();
  };

  // --------------------------------------------------
  // Leave add / edit
  // --------------------------------------------------

  const openAddForm = () => {
    setEditingLeaveId(null);
    setForm(emptyLeaveForm);
    setFormError("");
    setShowForm(true);
  };

  const openEditForm = (leave) => {
    setEditingLeaveId(leave.leave_id);

    setForm({
      from_date: String(leave.from_date || "").slice(0, 10),
      to_date: String(leave.to_date || "").slice(0, 10),
      from_time_period: leave.from_time_period || "AM",
      to_time_period: leave.to_time_period || "PM",
      remarks: leave.remarks || "",
    });

    setFormError("");
    setShowForm(true);
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;

    setForm((previous) => ({
      ...previous,
      [name]: value,
    }));
  };

  const handleSaveLeave = async (event) => {
    event.preventDefault();
    setFormError("");

    if (
      !form.from_date ||
      !form.to_date ||
      !form.remarks.trim()
    ) {
      setFormError("Please fill in the required fields.");
      return;
    }

    if (form.to_date < form.from_date) {
      setFormError("To Date cannot be earlier than From Date.");
      return;
    }

    const payload = {
      personnel_id: selectedPerson.personnel_id,
      from_date: form.from_date,
      to_date: form.to_date,
      from_time_period: form.from_time_period,
      to_time_period: form.to_time_period,
      remarks: form.remarks.trim(),
    };

    try {
      if (editingLeaveId) {
        await updateLeave({
          leave_id: editingLeaveId,
          ...payload,
        }).unwrap();
      } else {
        await addLeave(payload).unwrap();
      }

      await loadPersonLeaves(selectedPerson.personnel_id);
      await loadPersonnelPage({ reset: true });

      dispatch(dashboardApi.util.invalidateTags(["Dashboard"]));

      setShowForm(false);
      setEditingLeaveId(null);
      setForm(emptyLeaveForm);
    } catch (error) {
      setFormError(
        error?.data?.message ||
        error?.data?.error ||
        "Unable to save leave record."
      );
    }
  };

  // --------------------------------------------------
  // Leave delete
  // --------------------------------------------------

  const handleDeleteLeave = async () => {
    if (!deleteModal.leaveId) return;

    try {
      await deleteLeave(deleteModal.leaveId).unwrap();

      await loadPersonLeaves(selectedPerson.personnel_id);
      await loadPersonnelPage({ reset: true });

      dispatch(dashboardApi.util.invalidateTags(["Dashboard"]));

      // Close modal after successful deletion.
      setDeleteModal({
        open: false,
        leaveId: null,
      });
    } catch (error) {
      console.error("Unable to delete leave record:", error);
      window.alert(
        error?.data?.message ||
        "Unable to delete leave record."
      );
    }
  };

  const getPersonnelImageUrl = (imagePath) => {
    if (!imagePath) return "";
    if (/^https?:\/\//i.test(imagePath)) return imagePath;

    const apiUrl = "http://192.168.1.45:4000/api/";
    const serverOrigin = apiUrl.replace(/\/api\/?$/, "");
    return `${serverOrigin}${imagePath.startsWith("/") ? "" : "/"}${imagePath}`;
  };

  // --------------------------------------------------
  // Export personnel leave report
  // --------------------------------------------------

  const handleExportExcel = async () => {
    if (dateError) {
      window.alert(dateError);
      return;
    }

    try {
      const blob = await exportPersonnelLeavesExcel({
        search: search.trim(),
        from_date: leaveFromDate || "",
        to_date: leaveToDate || "",
        batch_no: selectedBatch || undefined,
      }).unwrap();

      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = downloadUrl;
      link.download = "leave-report.xlsx";

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        window.URL.revokeObjectURL(downloadUrl);
      }, 1000);
    } catch (error) {
      console.error("Personnel leave Excel export failed:", error);

      window.alert(
        error?.data?.message ||
        "Unable to download the personnel leave report. Please try again."
      );
    }
  };

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden bg-gray-50 p-2 sm:gap-3 sm:p-3 md:p-4">

      {/* Page heading */}
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="text-lg font-bold text-gray-800 sm:text-xl">
            Leave Management
          </h1>

          <p className="mt-0.5 hidden text-xs text-gray-500 sm:mt-1 sm:block sm:text-sm">
            Manage personnel leave records and history.
          </p>
        </div>
      </div>

      {/* Personnel table */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-white shadow-sm">

        {/* Search and filters */}

        <div className="shrink-0 space-y-1.5 border-b p-2 sm:space-y-3 sm:p-3">
            <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2 sm:gap-4">
          {/* <div className="flex w-full flex-wrap items-center justify-between gap-3"> */}
            <div>
              <h2 className="text-sm font-semibold text-gray-800 sm:text-base">
                Personnel Records
              </h2>

              <p className="text-xs text-gray-500">
                Select a person to manage their leave records.
              </p>
            </div>

            <div className="flex shrink-0 flex-row gap-2 sm:justify-end">
            {/* //className="flex shrink-0 flex-wrap items-center gap-2" */}
              <button
                type="button"
                onClick={() => setShowBulkModal(true)}
                className="inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-red-500 px-2 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-600 sm:flex-none sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
              >
                <Users size={16} className="shrink-0 sm:h-[19px] sm:w-[19px]" />
                Add Bulk Leave
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                disabled={isExportingExcel || Boolean(dateError)}
                className="inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-green-600 px-2 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60 sm:flex-none sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
              >
                <FileSpreadsheet size={16} className="shrink-0 sm:h-[19px] sm:w-[19px]" />
                {isExportingExcel ? "Generating..." : "Excel Report"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr_1fr_auto]">

            {/* Search */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-gray-700">
                Search Personnel
              </label>

              <div className="relative min-w-0">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-700"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search"
                  className="h-10 w-full min-w-0 rounded-lg border bg-white px-3 py-2 pl-10 text-xs outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100 sm:text-sm"
                />
              </div>
            </div>

            {/* Batch filter */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-gray-700">
                Filter by Batch
              </label>

              <Select
                value={selectedBatch || "all"}
                onValueChange={(value) =>
                  setSelectedBatch(value === "all" ? "" : value)
                }
                disabled={batchesLoading}
              >
                <SelectTrigger className="!h-10 min-h-10 w-full min-w-0 rounded-lg border bg-white px-3 text-xs sm:text-sm">
                  <SelectValue
                    placeholder={
                      batchesLoading ? "Loading batches..." : "All Batches"
                    }
                  />
                </SelectTrigger>

                <SelectContent
                  position="popper"
                  align="start"
                  side="bottom"
                  sideOffset={4}
                  avoidCollisions
                  collisionPadding={8}
                  className="z-[9999] w-[var(--radix-select-trigger-width)]"
                >
                  <SelectItem value="all">
                    <span className="flex w-full items-center justify-between gap-4">
                      <span>All Batches</span>
                    </span>
                  </SelectItem>

                  {batches.map((batch) => (
                    <SelectItem
                      key={batch.batch_no}
                      value={String(batch.batch_no)}
                    >
                      <span className="flex w-full items-center justify-between gap-4">
                        <span>{batch.batch_no}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {batchesError && (
                <p className="mt-1 text-[11px] text-red-600">
                  Unable to load batch numbers.
                </p>
              )}
            </div>

            {/* Leave From Date */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-gray-700">
                Leave From Date
              </label>

              <input
                type="date"
                value={leaveFromDate}
                max={leaveToDate || undefined}
                onChange={(event) => setLeaveFromDate(event.target.value)}
                className="h-10 w-full min-w-0 rounded-lg border bg-white px-2 py-0 text-xs outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100 sm:px-3 sm:text-sm"
              />
            </div>

            {/* Leave To Date */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-gray-700">
                Leave To Date
              </label>

              <input
                type="date"
                value={leaveToDate}
                min={leaveFromDate || undefined}
                onChange={(event) => setLeaveToDate(event.target.value)}
                className="h-10 w-full min-w-0 rounded-lg border bg-white px-2 py-0 text-xs outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100 sm:px-3 sm:text-sm"
              />
            </div>

            {/* Clear */}
            <div className="flex items-end">
              <button
                type="button"
                onClick={() => {
                  setSelectedBatch("");
                  clearFilters();
                }}
                disabled={!hasFilters && !selectedBatch}
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 text-xs text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto sm:px-4 sm:text-sm"
              >
                <RotateCcw size={15} />
                Clear
              </button>
            </div>
          </div>

          {dateError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
              {dateError}
            </p>
          )}

          {!dateError && rangeLabel && (
            <p className="text-xs text-gray-500">
              <CalendarDays size={13} className="mr-1 inline" />
              Showing personnel who have leave records {rangeLabel}.
            </p>
          )}

          {personnelLoadError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
              {personnelLoadError}
            </p>
          )}
        </div>

        {/* Bulk leave success message - displayed below search and filters */}
       {notice && (
  <div className="mx-2 mt-2 flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-700 sm:mx-3 sm:mt-3 sm:text-sm">
    <span>{notice}</span>

    <button
      type="button"
      onClick={() => setNotice("")}
      className="shrink-0 rounded-md p-1 text-green-700 transition hover:bg-green-100 hover:text-green-900"
      aria-label="Dismiss notification"
      title="Dismiss"
    >
      <X size={17} />
    </button>
  </div>
)}
        {/* Horizontal scroll area */}
        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div className="flex h-full min-w-[850px] flex-col">

            {/* Table header */}
            <div className="shrink-0 border-b bg-gray-50">
              <div className="grid grid-cols-[60px_100px_minmax(220px,1.5fr)_110px_minmax(160px,1.2fr)_110px] px-2 py-2 text-[10px] font-semibold uppercase text-gray-700 sm:px-4 sm:text-xs">
                <div>Sl. No.</div>
                <div>Batch No.</div>
                <div>Name</div>
                <div>WBP ID</div>
                <div>Recruited Unit</div>
                <div className="text-center">Action</div>
              </div>
            </div>

            {/* Virtual personnel list */}
            <div className="min-h-0 flex-1 overflow-hidden">
              <VirtualList
                items={personnel}
                estimateSize={38}
                overscan={8}
                getItemKey={(person, index) =>
                  person.personnel_id ?? index
                }
                emptyMessage={
                  personnelLoadingMore
                    ? "Loading personnel..."
                    : "No personnel records found."
                }
                hasMore={
                  personnelHasMore && !personnelLoadError
                }
                isLoadingMore={personnelLoadingMore}
                onEndReached={loadPersonnelPage}
                endThreshold={10}
                loadingText="Loading more personnel..."
                renderItem={(person) => (
                  <div
                    className="grid h-[38px] grid-cols-[60px_100px_minmax(220px,1.5fr)_110px_minmax(160px,1.2fr)_110px] items-center border-b px-2 text-xs transition-colors hover:bg-gray-50 sm:h-[42px] sm:px-4 sm:text-sm"
                    key={person.personnel_id}
                  >
                    {/* Serial Number */}
                    <div
                      className="min-w-0 truncate pr-2 text-xs text-gray-600 sm:text-sm"
                      title={String(person.serial_no ?? "-")}
                    >
                      {person.serial_no ?? "-"}
                    </div>

                    {/* Batch Number */}
                    <div
                      className="min-w-0 truncate pr-2 text-xs text-gray-600 sm:text-sm"
                      title={String(person.batch_no ?? "-")}
                    >
                      {person.batch_no ?? "-"}
                    </div>

                    {/* Name + Punishment Icon + PTS */}
                    <div className="min-w-0 overflow-hidden">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <p
                          className="min-w-0 truncate text-xs font-medium text-gray-800 sm:text-sm"
                          title={person.name || "-"}
                        >
                          {person.name || "-"}
                        </p>

                        {Number(person.punishment_count) > 2 && (
                          <span
                            title={`${person.punishment_count} punishment records`}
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
                        className="truncate text-[10px] text-gray-400 sm:text-[11px]"
                        title={`PTS: ${person.pts_chest_no || "-"}`}
                      >
                        PTS: {person.pts_chest_no || "-"}
                      </p>
                    </div>

                    {/* WBP ID */}
                    <div
                      className="min-w-0 truncate pr-2 text-xs text-gray-600 sm:text-sm"
                      title={person.wbp_id || "-"}
                    >
                      {person.wbp_id || "-"}
                    </div>

                    {/* Recruited Unit */}
                    <div
                      className="min-w-0 truncate pr-2 text-xs text-gray-600 sm:text-sm"
                      title={person.recruited_unit || "-"}
                    >
                      {person.recruited_unit || "-"}
                    </div>

                    {/* Manage Leave */}
                    <div className="flex justify-center">
                      <button
                        type="button"
                        onClick={() => openManageLeave(person)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-1.5 py-1 text-[11px] font-medium text-red-600 transition hover:bg-red-50 sm:px-2 sm:text-xs"
                      >
                        Manage
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              />
            </div>
          </div>
        </div>

        {/* List footer */}
        <div className="shrink-0 border-t bg-gray-50 px-4 py-2 text-[11px] text-gray-500">
          {personnelLoadingMore
            ? "Loading more personnel..."
            : personnel.length > 0 && !personnelHasMore
              ? "All matching personnel loaded."
              : ""}

          {personnelLoadError && (
            <button
              type="button"
              onClick={retryPersonnel}
              className="ml-2 text-red-600 underline"
            >
              Retry
            </button>
          )}
        </div>
      </div>

      {/* ------------------------------------------------
          Leave management side panel
      ------------------------------------------------ */}

      {selectedPerson && (
        <div className="fixed inset-0 z-[100] flex justify-end overflow-hidden">

          {/* Overlay */}
          <div
            className="absolute inset-0 bg-black/40"
            onClick={closeManagePanel}
          />

          {/* Panel */}
          <div className="relative flex h-full w-full max-w-2xl flex-col overflow-hidden bg-white shadow-2xl">

            {/* Panel heading */}
            <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between border-b bg-white px-4 py-3 sm:px-5 sm:py-4">
              <div>
                <h2 className="text-lg font-bold text-gray-800">
                  Manage Leave
                </h2>

                <p className="mt-1 text-xs text-gray-500">
                  Personnel leave management
                </p>
              </div>

              <button
                type="button"
                onClick={closeManagePanel}
                className="cursor-pointer rounded-lg p-2 text-gray-500 hover:bg-gray-100"
              >
                <X size={20} />
              </button>
            </div>

            {/* Panel content */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3 sm:space-y-6 sm:p-5">

              {/* Personnel summary (read-only) */}
              <div className="rounded-xl border bg-gray-50 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-red-100 text-lg font-bold text-red-600">
                      {selectedPerson.personnel_image ? (
                        <img
                          src={getPersonnelImageUrl(selectedPerson.personnel_image)}
                          alt={`${selectedPerson.name || "Personnel"} profile`}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <UserRound size={18} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <h3 className="truncate font-semibold text-gray-800">
                        {selectedPerson.name}
                      </h3>

                      <p className="mt-1 text-xs text-gray-500">
                        WBP ID:- {selectedPerson.wbp_id || "No WBP ID"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-3 sm:mt-5 sm:grid-cols-2 sm:gap-4">
                  <div className="flex items-start gap-2">
                    <MapPin size={16} className="mt-0.5 shrink-0 text-gray-400" />

                    <div className="min-w-0">
                      <p className="text-xs text-gray-400">Home District</p>
                      <p className="text-sm font-medium text-gray-700">
                        {selectedPerson.home_district || "-"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Building2 size={16} className="mt-0.5 shrink-0 text-gray-400" />

                    <div className="min-w-0">
                      <p className="text-xs text-gray-400">Recruited Unit</p>
                      <p className="text-sm font-medium text-gray-700">
                        {selectedPerson.recruited_unit || "-"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Layers size={16} className="mt-0.5 shrink-0 text-gray-400" />

                    <div className="min-w-0">
                      <p className="text-xs text-gray-400">Batch No.</p>
                      <p className="text-sm font-medium text-gray-700">
                        {selectedPerson.batch_no || "-"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Add leave button */}
              {!showForm && (
                <button
                  type="button"
                  onClick={openAddForm}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-500 py-3 font-medium text-white transition hover:bg-red-600"
                >
                  <Plus size={18} />
                  Add Leave Record
                </button>
              )}

              {/* Leave form */}
              {showForm && (
                <form
                  onSubmit={handleSaveLeave}
                  className="space-y-4 rounded-xl border p-4"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-semibold text-gray-800">
                        {editingLeaveId
                          ? "Edit Leave Record"
                          : "New Leave Record"}
                      </h3>

                      <p className="mt-1 text-xs text-gray-500">
                        Enter leave date and details.
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setShowForm(false);
                        setEditingLeaveId(null);
                      }}
                      className="cursor-pointer text-gray-400 hover:text-gray-700"
                    >
                      <X size={18} />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        From Date *
                      </label>

                      <input
                        type="date"
                        name="from_date"
                        inputMode="numeric"
                        autoComplete="off"
                        value={form.from_date}
                        onChange={handleFormChange}
                        required
                        className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-100"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        To Date *
                      </label>

                      <input
                        type="date"
                        name="to_date"
                        value={form.to_date}
                        min={form.from_date || undefined}
                        onChange={handleFormChange}
                        required
                        className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-100"
                      />
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        From Time
                      </label>

                      <div className="flex gap-2">
                        <select
                          name="from_time_period"
                          value={form.from_time_period}
                          onChange={handleFormChange}
                          className="w-24 rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-100"
                        >
                          <option value="AM">AM</option>
                          <option value="PM">PM</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="mb-1.5 block text-sm font-medium text-gray-700">
                        To Time
                      </label>

                      <div className="flex gap-2">
                        <select
                          name="to_time_period"
                          value={form.to_time_period}
                          onChange={handleFormChange}
                          className="w-24 rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-100"
                        >
                          <option value="AM">AM</option>
                          <option value="PM">PM</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-gray-700">
                      Remarks *
                    </label>

                    <input
                      type="text"
                      name="remarks"
                      value={form.remarks}
                      onChange={handleFormChange}
                      placeholder="Example: CL, EOL, ML"
                      required
                      maxLength={255}
                      className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-100"
                    />
                  </div>

                  {formError && (
                    <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                      {formError}
                    </p>
                  )}

                  <div className="flex justify-end gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setShowForm(false);
                        setEditingLeaveId(null);
                      }}
                      className="cursor-pointer rounded-lg border px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-50"
                    >
                      Cancel
                    </button>

                    <button
                      type="submit"
                      disabled={isAddingLeave || isUpdatingLeave}
                      className="cursor-pointer rounded-lg bg-red-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-60"
                    >
                      {isAddingLeave || isUpdatingLeave
                        ? "Saving..."
                        : editingLeaveId
                          ? "Update Leave"
                          : "Save Leave"}
                    </button>
                  </div>
                </form>
              )}

              {/* Leave history */}
              <div>
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold text-gray-800">
                      Leave History
                    </h3>

                    <p className="mt-1 text-xs text-gray-500">
                      {leaveRecords.length} leave records
                    </p>
                  </div>

                  <div className="rounded-lg bg-orange-50 p-2 text-orange-600">
                    <CalendarDays size={20} />
                  </div>
                </div>

                {leaveLoading ? (
                  <div className="rounded-xl border py-10 text-center text-sm text-gray-500">
                    Loading leave history...
                  </div>
                ) : leaveError ? (
                  <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-600">
                    {leaveError}
                  </div>
                ) : leaveRecords.length === 0 ? (
                  <div className="rounded-xl border border-dashed py-10 text-center">
                    <FileText
                      size={30}
                      className="mx-auto mb-2 text-gray-300"
                    />

                    <p className="text-xs text-gray-500">
                      No leave records found.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {[...leaveRecords]
                      .sort((a, b) =>
                        String(b.from_date).localeCompare(
                          String(a.from_date)
                        )
                      )
                      .map((leave) => (
                        <div
                          key={leave.leave_id}
                          className="rounded-xl border p-4 transition hover:border-gray-300"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 text-sm text-gray-700">
                                <CalendarDays
                                  size={15}
                                  className="text-gray-400"
                                />

                                <span>
                                  {formatDate(leave.from_date)}

                                  {String(leave.from_date).slice(0, 10) !==
                                    String(leave.to_date).slice(0, 10)
                                    ? ` - ${formatDate(leave.to_date)}`
                                    : ""}
                                </span>
                              </div>

                              {(leave.from_time || leave.to_time) && (
                                <div className="mt-2 flex items-center gap-2 text-xs text-gray-500">
                                  <Clock size={14} />
                                  <span>
                                    {leave.from_time_period || "-"} to{" "}
                                    {leave.to_time_period || "-"}
                                  </span>
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditForm(leave)}
                                className="flex cursor-pointer items-center gap-1 rounded-lg px-3 py-2 text-xs text-blue-600 hover:bg-blue-50"
                              >
                                <Pencil size={14} />
                                Edit
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  setDeleteModal({
                                    open: true,
                                    leaveId: leave.leave_id,
                                  })
                                }
                                className="cursor-pointer rounded-lg px-2 py-2 text-xs text-red-600 hover:bg-red-50"
                              >
                                Delete
                              </button>
                            </div>
                          </div>

                          <div className="mt-3 border-t pt-3">
                            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
                              Remarks
                            </p>

                            <p
                              className="break-words text-sm leading-5 text-gray-700"
                              title={leave.remarks || ""}
                            >
                              {String(leave.remarks || "").length > 140
                                ? `${String(leave.remarks).slice(0, 140)}...`
                                : leave.remarks || "-"}
                            </p>
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk leave modal (mounted fresh each time it opens) */}
     {showBulkModal && (
  <BulkAddModal
    config={{
      title: "Add Bulk Leave",
      description: "Add the same leave record to multiple personnel.",
      submitLabel: "Add Leave",
      fields: [
        {
            name: "from_date",
            label: "From Date",
            type: "date",
            required: true,
            maxField: "to_date",
        },
        {
            name: "to_date",
            label: "To Date",
            type: "date",
            required: true,
            minField: "from_date",
        },
        {
            name: "from_time_period",
            label: "From Time",
            type: "select",
             options: [
            { value: "AM", label: "AM" },
            { value: "PM", label: "PM" },
          ],
            initial: "AM",
            compact: true,
        },
        {
            name: "to_time_period",
            label: "To Time",
            type: "select",
            options: [
            { value: "AM", label: "AM" },
            { value: "PM", label: "PM" },
          ],
            initial: "PM",
            compact: true,
        },
        {
            name: "remarks",
            label: "Remarks",
            type: "text",
            required: true,
            maxLength: 255,
            placeholder: "Example: CL, EOL, ML",
            full: true,
        },
    ],
      validate: (values) => {
        if (values.to_date < values.from_date) {
          return "To Date cannot be earlier than From Date.";
        }

        return "";
      },
    }}
    onSubmit={(payload) => addBulkLeaves(payload).unwrap()}
    onClose={() => setShowBulkModal(false)}
    onSaved={handleBulkSaved}
  />
)}

      <DeleteAlertModal
        open={deleteModal.open}
        onClose={() =>
          setDeleteModal({
            open: false,
            leaveId: null,
          })
        }
        onConfirm={handleDeleteLeave}
        isDeleting={isDeletingLeave}
        itemName="this leave record"
      />
    </div>
  );
}