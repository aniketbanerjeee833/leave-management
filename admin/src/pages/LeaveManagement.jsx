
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
} from "lucide-react";

import { dashboardApi } from "@/redux/api/dashboardApi";

import {
  


  
  useLazyGetPersonnelByIdQuery,
  useGetPersonnelBatchesQuery,
} from "@/redux/api/personnelApi";
import {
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

  const apiUrl = "http://localhost:4000/api/";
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
      link.download = "personnel-leave-report.xlsx";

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
    <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden bg-gray-50 p-3 md:p-4">

      {/* Page heading */}
      <div className="shrink-0">
        <h1 className="text-xl font-bold text-gray-800">
          Leave Management
        </h1>

        <p className="mt-1 text-sm text-gray-500">
          Manage personnel leave records and history.
        </p>
      </div>

      {/* Personnel table */}
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-white shadow-sm">

        {/* Search and filters */}

        <div className="shrink-0 space-y-3 border-b p-3">
          <div className="flex w-full items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-gray-800">
                Personnel Records
              </h2>

              <p className="text-xs text-gray-500">
                Select a person to manage their leave records.
              </p>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              disabled={isExportingExcel || Boolean(dateError)}
              className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-green-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <FileSpreadsheet size={19} />
              {isExportingExcel ? "Generating..." : "Excel Report"}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr_1fr_auto]">

            {/* Search */}
            <div>
              <label className="mb-1 block text-[11px] font-medium text-gray-700">
                Search Personnel
              </label>

              <div className="relative">
                <Search
                  size={18}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-700"
                />

                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search"
                  className="h-10 w-full rounded-lg border py-0 pl-10 pr-3 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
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
                <SelectTrigger className="!h-10 min-h-10 w-full rounded-lg border bg-white px-3 text-sm">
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
                      {/* <span className="text-xs text-gray-500">
                        {batches.reduce(
                          (total, batch) =>
                            total + Number(batch.total_personnel || 0),
                          0
                        )} personnel
                      </span> */}
                    </span>
                  </SelectItem>

                  {batches.map((batch) => (
                    <SelectItem
                      key={batch.batch_no}
                      value={String(batch.batch_no)}
                    >
                      <span className="flex w-full items-center justify-between gap-4">
                        <span>{batch.batch_no}</span>
                        {/* <span className="whitespace-nowrap text-xs text-gray-500">
                          {batch.total_personnel} personnel
                        </span> */}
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
                className="h-10 w-full rounded-lg border px-3 py-0 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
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
                className="h-10 w-full rounded-lg border px-3 py-0 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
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
                className="inline-flex h-10 w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-sm text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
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

        {/* Horizontal scroll area */}
        <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
          <div className="flex h-full min-w-[1000px] flex-col">

            {/* Table header */}
            <div className="shrink-0 border-b bg-gray-50">
              <div className="grid grid-cols-[70px_100px_1.5fr_1fr_1fr_1.3fr_120px] px-4 py-2 text-xs font-semibold uppercase text-gray-700">
                <div>Sl. No.</div>
                <div>Batch No.</div>
                <div>Name</div>
                <div>WBP ID</div>
                <div>District</div>
                <div>Recruited Unit</div>
                <div className="text-center">Action</div>
              </div>
            </div>

            {/* Virtual personnel list */}
            <div className="min-h-0 flex-1 overflow-hidden">
    <VirtualList
        items={personnel}
        estimateSize={48}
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
                className="grid h-[48px] grid-cols-[minmax(0,70px)_minmax(0,100px)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_120px] items-center border-b px-4 transition-colors hover:bg-gray-50"
                key={person.personnel_id}
            >
                {/* Serial Number */}
                <div
                    className="min-w-0 truncate pr-2 text-sm text-gray-600"
                    title={String(person.serial_no ?? "-")}
                >
                    {person.serial_no ?? "-"}
                </div>

                {/* Batch Number */}
                <div
                    className="min-w-0 truncate pr-2 text-sm text-gray-600"
                    title={String(person.batch_no ?? "-")}
                >
                    {person.batch_no ?? "-"}
                </div>

                {/* Name + Punishment Icon + PTS */}
                <div className="min-w-0 overflow-hidden">
                    <div className="flex min-w-0 items-center gap-1.5">
                        <p
                            className="min-w-0 truncate text-sm font-medium text-gray-800"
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
                        className="truncate text-[11px] text-gray-400"
                        title={`PTS: ${person.pts_chest_no || "-"}`}
                    >
                        PTS: {person.pts_chest_no || "-"}
                    </p>
                </div>

                {/* WBP ID */}
                <div
                    className="min-w-0 truncate pr-2 text-sm text-gray-600"
                    title={person.wbp_id || "-"}
                >
                    {person.wbp_id || "-"}
                </div>

                {/* Home District */}
                <div
                    className="min-w-0 truncate pr-2 text-sm text-gray-600"
                    title={person.home_district || "-"}
                >
                    {person.home_district || "-"}
                </div>

                {/* Recruited Unit */}
                <div
                    className="min-w-0 truncate pr-2 text-sm text-gray-600"
                    title={person.recruited_unit || "-"}
                >
                    {person.recruited_unit || "-"}
                </div>

                {/* Manage Leave */}
                <div className="flex justify-center">
                    <button
                        type="button"
                        onClick={() => openManageLeave(person)}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-red-600 transition hover:bg-red-50"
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
            <div className="sticky top-0 z-20 flex items-center justify-between border-b bg-white px-5 py-4">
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
            <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">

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
                        {selectedPerson.wbp_id || "No WBP ID"}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-5 grid grid-cols-2 gap-4">
                  <div className="flex items-start gap-2">
                    <MapPin
                      size={16}
                      className="mt-0.5 text-gray-400"
                    />

                    <div>
                      <p className="text-xs text-gray-400">
                        Home District
                      </p>

                      <p className="text-sm font-medium text-gray-700">
                        {selectedPerson.home_district || "-"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-2">
                    <Building2
                      size={16}
                      className="mt-0.5 text-gray-400"
                    />

                    <div>
                      <p className="text-xs text-gray-400">
                        Recruited Unit
                      </p>

                      <p className="text-sm font-medium text-gray-700">
                        {selectedPerson.recruited_unit || "-"}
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