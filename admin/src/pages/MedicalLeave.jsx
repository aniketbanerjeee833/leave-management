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
    ChevronRight,
    FileText,
    HeartPulse,
    Save,
    ArrowLeft,
    RotateCcw,
    ShieldAlert,
    UserRound,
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
    useAddMedicalLeaveMutation,
    useAddBulkMedicalLeavesMutation,
    useLazyGetAllMedicalLeavesQuery,
    useUpdateMedicalLeaveMutation,
    useDeleteMedicalLeaveMutation,
    useLazyExportMedicalLeaveExcelQuery,
} from "@/redux/api/medicalApi";

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import BulkAddModal from "@/components/Modal/BulkAddModal";

import usePersonnelList from "@/hooks/usePersonnelList";
import usePersonRecords from "@/hooks/usePersonRecords";
import useLockBodyScroll from "@/hooks/useLockBodyScroll";

import { getRecord, formatDate } from "@/utils/recordHelpers";

const filterInputClass =
    "h-10 min-w-0 w-full rounded-lg border bg-white px-3 py-0 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100";

const emptyMedicalLeaveForm = {
    from_date: "",
    to_date: "",
    purpose: "",
};

// --------------------------------------------------
// Main page
// --------------------------------------------------

export default function MedicalLeave() {
    const dispatch = useDispatch();

    // ---------------- Batch filter ----------------

    const [searchParams, setSearchParams] = useSearchParams();

    const [selectedBatch, setSelectedBatch] = useState(
        () => searchParams.get("batch_no") || ""
    );

    // Keep batch_no in the URL so the filter survives refresh/share.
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
        fromDate,
        setFromDate,
        toDate,
        setToDate,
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
        fromParam: "medical_from_date",
        toParam: "medical_to_date",
        batchNo: selectedBatch,
    });

    // ---------------- Selected personnel ----------------

    const [selectedPerson, setSelectedPerson] = useState(null);

    useLockBodyScroll(Boolean(selectedPerson));

    // ---------------- Bulk medical leave ----------------

    const [showBulkModal, setShowBulkModal] = useState(false);
    const [notice, setNotice] = useState("");

    // Hide the success message after a few seconds.
    useEffect(() => {
        if (!notice) return;

        const timer = setTimeout(() => setNotice(""), 5000);

        return () => clearTimeout(timer);
    }, [notice]);

    // ---------------- Medical leave form ----------------

    const [form, setForm] = useState(emptyMedicalLeaveForm);
    const [formError, setFormError] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingMedicalLeaveId, setEditingMedicalLeaveId] = useState(null);
    const [deleteModal, setDeleteModal] = useState({
        open: false,
        medicalLeaveId: null,
    });

    // ---------------- RTK Query hooks ----------------

    const [triggerPerson] = useLazyGetPersonnelByIdQuery();
    const [triggerMedicalLeaves] = useLazyGetAllMedicalLeavesQuery();

    const [
        exportMedicalLeavesExcel,
        { isFetching: isExportingExcel },
    ] = useLazyExportMedicalLeaveExcelQuery();

    const [addMedicalLeave, { isLoading: isAddingMedicalLeave }] =
        useAddMedicalLeaveMutation();

    const [addBulkMedicalLeaves] =
        useAddBulkMedicalLeavesMutation();

    const [updateMedicalLeave, { isLoading: isUpdatingMedicalLeave }] =
        useUpdateMedicalLeaveMutation();

    const [deleteMedicalLeave, { isLoading: isDeletingMedicalLeave }] =
        useDeleteMedicalLeaveMutation();

    // ---------------- Medical leave history ----------------

    const {
        records: medicalRecords,
        loading: medicalLoading,
        error: medicalError,
        load: loadPersonMedicalLeaves,
        reset: resetMedicalLeaves,
    } = usePersonRecords(triggerMedicalLeaves, "medical_leave");

    // --------------------------------------------------
    // Bulk medical leave saved
    // --------------------------------------------------

    const handleBulkSaved = async (result) => {
        setShowBulkModal(false);
        setNotice(result?.message || "Medical leave added successfully.");

        await loadPersonnelPage({ reset: true });

        dispatch(
            dashboardApi.util.invalidateTags(["Dashboard"])
        );
    };

    // --------------------------------------------------
    // Open personnel management panel
    // --------------------------------------------------

    const openManageMedicalLeave = async (person) => {
        setSelectedPerson(person);

        setShowForm(false);
        setEditingMedicalLeaveId(null);

        setForm(emptyMedicalLeaveForm);
        setFormError("");

        resetMedicalLeaves();

        try {
            const [personResponse] = await Promise.all([
                triggerPerson(person.personnel_id, false).unwrap(),
                loadPersonMedicalLeaves(person.personnel_id),
            ]);

            const fullPerson = getRecord(personResponse);

            if (fullPerson?.personnel_id) {
                setSelectedPerson(fullPerson);
            }
        } catch (error) {
            console.error("Unable to load personnel details:", error);
        }
    };

    // --------------------------------------------------
    // Close management panel
    // --------------------------------------------------

    const closeManagePanel = () => {
        setSelectedPerson(null);

        setShowForm(false);
        setEditingMedicalLeaveId(null);

        setForm(emptyMedicalLeaveForm);
        setFormError("");

        setDeleteModal({ open: false, medicalLeaveId: null });

        resetMedicalLeaves();
    };

    // --------------------------------------------------
    // Add medical leave form
    // --------------------------------------------------

    const openAddForm = () => {
        setEditingMedicalLeaveId(null);
        setForm(emptyMedicalLeaveForm);
        setFormError("");
        setShowForm(true);
    };

    // --------------------------------------------------
    // Edit medical leave form
    // --------------------------------------------------

    const openEditForm = (medicalLeave) => {
        setEditingMedicalLeaveId(medicalLeave.medical_leave_id);

        setForm({
            from_date: String(
                medicalLeave.from_date || ""
            ).slice(0, 10),

            to_date: String(medicalLeave.to_date || "").slice(0, 10),
            purpose: medicalLeave.purpose || "",
        });

        setFormError("");
        setShowForm(true);
    };

    // --------------------------------------------------
    // Form change
    // --------------------------------------------------

    const handleFormChange = (event) => {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));

        setFormError("");
    };

    // --------------------------------------------------
    // Save medical leave
    // --------------------------------------------------

    const handleSaveMedicalLeave = async (event) => {
        event.preventDefault();
        setFormError("");

        if (!form.from_date || !form.to_date || !form.purpose.trim()) {
            setFormError("Please fill in all required fields.");
            return;
        }

        if (form.from_date > form.to_date) {
            setFormError("From Date cannot be after To Date.");
            return;
        }

        if (form.purpose.trim().length > 5000) {
            setFormError("Purpose cannot exceed 5000 characters.");
            return;
        }

        const payload = {
            personnel_id: selectedPerson.personnel_id,
            from_date: form.from_date,
            to_date: form.to_date,
            purpose: form.purpose.trim(),
        };

        try {
            if (editingMedicalLeaveId) {
                await updateMedicalLeave({
                    medical_leave_id: editingMedicalLeaveId,
                    ...payload,
                }).unwrap();
            } else {
                await addMedicalLeave(payload).unwrap();
            }

            await loadPersonMedicalLeaves(selectedPerson.personnel_id);

            dispatch(
                dashboardApi.util.invalidateTags(["Dashboard"])
            );

            setShowForm(false);
            setEditingMedicalLeaveId(null);
            setForm(emptyMedicalLeaveForm);

        } catch (error) {
            console.error("Failed to save medical leave:", error);

            setFormError(
                error?.data?.message ||
                error?.data?.error ||
                "Unable to save medical leave record."
            );
        }
    };

    // --------------------------------------------------
    // Delete medical leave
    // --------------------------------------------------

    const handleDeleteMedicalLeave = async () => {
        if (!deleteModal.medicalLeaveId || isDeletingMedicalLeave) return;

        try {
            await deleteMedicalLeave(deleteModal.medicalLeaveId).unwrap();

            await loadPersonMedicalLeaves(selectedPerson.personnel_id);

            dispatch(
                dashboardApi.util.invalidateTags(["Dashboard"])
            );

            setDeleteModal({ open: false, medicalLeaveId: null });

        } catch (error) {
            console.error("Failed to delete medical leave:", error);

            window.alert(
                error?.data?.message ||
                error?.data?.error ||
                "Unable to delete medical leave record."
            );
        }
    };

    // --------------------------------------------------
    // Cancel form
    // --------------------------------------------------

    const cancelForm = () => {
        setShowForm(false);
        setEditingMedicalLeaveId(null);
        setForm(emptyMedicalLeaveForm);
        setFormError("");
    };

    // --------------------------------------------------
    // Export medical leave report
    // --------------------------------------------------

    const handleExportExcel = async () => {
        if (dateError) {
            window.alert(dateError);
            return;
        }

        try {
            const blob = await exportMedicalLeavesExcel({
                search: search.trim(),
                from_date: fromDate || "",
                to_date: toDate || "",
                batch_no: selectedBatch || undefined,
            }).unwrap();

            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = downloadUrl;
            link.download = "medical-leave-report.xlsx";

            document.body.appendChild(link);
            link.click();
            link.remove();

            window.setTimeout(() => {
                window.URL.revokeObjectURL(downloadUrl);
            }, 1000);
        } catch (error) {
            console.error("Medical leave Excel export failed:", error);

            window.alert(
                error?.data?.message ||
                "Unable to download the medical leave report. Please try again."
            );
        }
    };

    // --------------------------------------------------
    // Personnel image URL
    // --------------------------------------------------

    const getPersonnelImageUrl = (imagePath) => {
        if (!imagePath) return "";

        if (/^https?:\/\//i.test(imagePath)) return imagePath;

        const apiUrl = "http://192.168.1.45:4000/api/";
        const serverOrigin = apiUrl.replace(/\/api\/?$/, "");

        return `${serverOrigin}${imagePath.startsWith("/") ? "" : "/"}${imagePath}`;
    };

    // --------------------------------------------------
    // Render
    // --------------------------------------------------

    return (
        <div className="flex h-full min-h-0 flex-col gap-2 overflow-hidden bg-gray-50 p-2 sm:gap-3 sm:p-3 md:p-4">

            {/* Page heading */}

            <div className="shrink-0">
                <h1 className="text-lg font-bold text-gray-800 sm:text-xl">
                    Medical Leave Management
                </h1>

                <p className="mt-0.5 text-xs text-gray-500 sm:mt-1 sm:text-sm">
                    Manage personnel medical leave records and history.
                </p>
            </div>

            {/* Personnel table */}

            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-white shadow-sm">

                {/* Search and filters */}

                <div className="shrink-0 space-y-1.5 border-b p-2 sm:space-y-3 sm:p-3">

                    <div 
                    className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2 sm:gap-4"
                    // className="flex w-full items-center justify-between gap-4"
                    >
                        <div>
                            <h2 className="text-base font-semibold text-gray-800">
                                Personnel Records
                            </h2>

                            <p className="text-xs text-gray-500">
                                Select a person to manage their medical leave records.
                            </p>
                        </div>

                        <div 
                        className="flex shrink-0 flex-row gap-2 sm:justify-end"
                        //className="flex shrink-0 flex-wrap items-center gap-2"
                        >
                            <button
                                type="button"
                                onClick={() => setShowBulkModal(true)}
                                className="inline-flex min-w-0 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-red-500 px-2 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-red-600 sm:flex-none sm:gap-2 sm:px-4 sm:py-2.5 sm:text-sm"
                            >
                                <Users size={16} className="shrink-0 sm:h-[19px] sm:w-[19px]" />
                                Add Bulk Medical Leave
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

                    <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-[1.3fr_1fr_1fr_1fr_auto]">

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
                                    className={`${filterInputClass} pl-10`}
                                />
                            </div>
                        </div>

                        {/* Batch filter */}

                        <div>
                            <label className="mb-1 block text-[11px] font-medium text-gray-700">
                                Batch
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
                                            batchesLoading
                                                ? "Loading batches..."
                                                : "All Batches"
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
                                        All Batches
                                    </SelectItem>

                                    {batches.map((batch) => (
                                        <SelectItem
                                            key={batch.batch_no}
                                            value={String(batch.batch_no)}
                                        >
                                            {batch.batch_no}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>

                            {batchesError && (
                                <p className="mt-1 text-[11px] text-red-500">
                                    Unable to load batches.
                                </p>
                            )}
                        </div>

                        {/* From Date */}

                        <div>
                            <label className="mb-1 block text-[11px] font-medium text-gray-700">
                                Medical Leave From Date
                            </label>

                            <input
                                type="date"
                                value={fromDate}
                                max={toDate || undefined}
                                onChange={(event) => setFromDate(event.target.value)}
                                className={filterInputClass}
                            />
                        </div>

                        {/* To Date */}

                        <div>
                            <label className="mb-1 block text-[11px] font-medium text-gray-700">
                                Medical Leave To Date
                            </label>

                            <input
                                type="date"
                                value={toDate}
                                min={fromDate || undefined}
                                onChange={(event) => setToDate(event.target.value)}
                                className={filterInputClass}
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
                            Showing personnel who have medical leave records {rangeLabel}.
                        </p>
                    )}

                    {personnelLoadError && (
                        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
                            {personnelLoadError}
                        </p>
                    )}

                </div>

                {/* Bulk medical leave success message - displayed below search and filters */}
                {notice && (
                    <div className="mx-3 mt-3 flex items-center justify-between gap-3 rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">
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

                {/* Personnel list scroll area */}

                <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
                    
<div className="flex h-full min-w-[850px] flex-col">

    {/* Table header */}
    <div className="shrink-0 border-b bg-gray-50">
        <div className="grid grid-cols-[70px_100px_1.5fr_1fr_1.3fr_120px] px-3 py-2 text-[10px] font-semibold uppercase text-gray-700 sm:px-4 sm:text-xs">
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
                    className="grid h-[38px] grid-cols-[minmax(0,70px)_minmax(0,100px)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1.3fr)_120px] items-center border-b px-3 text-xs transition-colors hover:bg-gray-50 sm:h-[42px] sm:px-4 sm:text-sm"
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
                        className="whitespace-nowrap pr-2 text-xs text-gray-600 sm:text-sm"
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
                            className="truncate text-[11px] leading-4 text-gray-400"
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

                    {/* Manage Medical Leave */}
                    <div className="flex justify-center">
                        <button
                            type="button"
                            onClick={() =>
                                openManageMedicalLeave(person)
                            }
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
                Personnel side panel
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

                        <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between border-b bg-white px-5 py-4">

                            <div>
                                <h2 className="text-lg font-bold text-gray-800">
                                    Manage Personnel
                                </h2>

                                <p className="mt-1 text-xs text-gray-500">
                                    Personnel medical leave management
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

                            {/* Personnel summary */}

                            <div className="rounded-xl border bg-gray-50 p-4">

                                <div className="flex items-start gap-3">

                                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border bg-red-100 text-red-600">
                                        {selectedPerson.personnel_image ? (
                                            <img
                                                src={getPersonnelImageUrl(
                                                    selectedPerson.personnel_image
                                                )}
                                                alt={`${selectedPerson.name || "Personnel"} profile`}
                                                className="absolute inset-0 h-full w-full object-cover"
                                                onError={(event) => {
                                                    event.currentTarget.style.display = "none";
                                                }}
                                            />
                                        ) : (
                                            <div className="flex h-full w-full items-center justify-center">
                                                <UserRound size={26} />
                                            </div>
                                        )}
                                    </div>

                                    <div className="min-w-0">
                                        <h3 className="truncate font-semibold text-gray-800">
                                            WBP ID:- {selectedPerson.name}
                                        </h3>

                                        <p className="mt-1 text-xs text-gray-500">
                                            {selectedPerson.wbp_id || "No WBP ID"}
                                        </p>
                                    </div>

                                </div>

                               <div className="mt-5 grid grid-cols-2 gap-4">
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

                            {/* Add medical leave button */}

                            {!showForm && (
                                <button
                                    type="button"
                                    onClick={openAddForm}
                                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-500 py-3 font-medium text-white transition hover:bg-red-600"
                                >
                                    <Plus size={18} />
                                    Add Medical Leave Record
                                </button>
                            )}

                            {/* Medical leave form */}

                            {showForm && (
                                <form
                                    onSubmit={handleSaveMedicalLeave}
                                    className="space-y-4 rounded-xl border p-4"
                                >

                                    <div className="flex items-center justify-between">

                                        <div>
                                            <button
                                                type="button"
                                                onClick={cancelForm}
                                                className="mb-2 inline-flex items-center gap-1 text-xs text-gray-500 hover:text-gray-800"
                                            >
                                                <ArrowLeft size={14} />
                                                Back to history
                                            </button>

                                            <h3 className="font-semibold text-gray-800">
                                                {editingMedicalLeaveId
                                                    ? "Edit Medical Leave Record"
                                                    : "New Medical Leave Record"}
                                            </h3>

                                            <p className="mt-1 text-xs text-gray-500">
                                                Enter medical leave dates and purpose.
                                            </p>
                                        </div>

                                        <button
                                            type="button"
                                            onClick={cancelForm}
                                            className="cursor-pointer text-gray-400 hover:text-gray-700"
                                        >
                                            <X size={18} />
                                        </button>

                                    </div>

                                    {/* From date */}

                                    <div>
                                        <label className="mb-1.5 block text-sm font-medium text-gray-700">
                                            From Date *
                                        </label>

                                        <input
                                            type="date"
                                            name="from_date"
                                            value={form.from_date}
                                            max={form.to_date || undefined}
                                            onChange={handleFormChange}
                                            required
                                            className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                                        />
                                    </div>

                                    {/* To date */}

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
                                            className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                                        />
                                    </div>

                                    {/* Purpose */}

                                    <div>
                                        <label className="mb-1.5 block text-sm font-medium text-gray-700">
                                            Purpose *
                                        </label>

                                        <textarea
                                            name="purpose"
                                            value={form.purpose}
                                            onChange={handleFormChange}
                                            placeholder="Enter purpose of medical leave..."
                                            rows={4}
                                            maxLength={5000}
                                            required
                                            className="w-full resize-y rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                                        />

                                        <p className="mt-1 text-right text-[11px] text-gray-400">
                                            {form.purpose.length}/5000
                                        </p>
                                    </div>

                                    {/* Error */}

                                    {formError && (
                                        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                                            {formError}
                                        </p>
                                    )}

                                    {/* Form actions */}

                                    <div className="flex justify-end gap-3 border-t pt-4">

                                        <button
                                            type="button"
                                            onClick={cancelForm}
                                            className="cursor-pointer rounded-lg border px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-50"
                                        >
                                            Cancel
                                        </button>

                                        <button
                                            type="submit"
                                            disabled={
                                                isAddingMedicalLeave ||
                                                isUpdatingMedicalLeave
                                            }
                                            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                            <Save size={16} />

                                            {isAddingMedicalLeave || isUpdatingMedicalLeave
                                                ? "Saving..."
                                                : editingMedicalLeaveId
                                                    ? "Update Medical Leave"
                                                    : "Save Medical Leave"}
                                        </button>

                                    </div>

                                </form>
                            )}

                            {/* Medical leave history */}

                            <div>

                                <div className="mb-4 flex items-center justify-between">

                                    <div>
                                        <h3 className="font-semibold text-gray-800">
                                            Medical Leave History
                                        </h3>

                                        <p className="mt-1 text-xs text-gray-500">
                                            {medicalRecords.length} medical leave records
                                        </p>
                                    </div>

                                    <div className="rounded-lg bg-red-50 p-2 text-red-600">
                                        <HeartPulse size={20} />
                                    </div>

                                </div>

                                {medicalLoading ? (

                                    <div className="rounded-xl border py-10 text-center text-sm text-gray-500">
                                        Loading medical leave history...
                                    </div>

                                ) : medicalError ? (

                                    <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-600">
                                        {medicalError}
                                    </div>

                                ) : medicalRecords.length === 0 ? (

                                    <div className="rounded-xl border border-dashed py-10 text-center">

                                        <FileText
                                            size={30}
                                            className="mx-auto mb-2 text-gray-300"
                                        />

                                        <p className="text-xs text-gray-500">
                                            No medical leave records found.
                                        </p>

                                    </div>

                                ) : (

                                    <div className="space-y-3">

                                        {[...medicalRecords]
                                            .sort((a, b) =>
                                                String(b.from_date).localeCompare(
                                                    String(a.from_date)
                                                )
                                            )
                                            .map((medicalLeave) => (

                                                <div
                                                    key={medicalLeave.medical_leave_id}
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
                                                                    {formatDate(
                                                                        medicalLeave.from_date
                                                                    )} - {formatDate(medicalLeave.to_date)}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditForm(medicalLeave)
                                                                }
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
                                                                        medicalLeaveId:
                                                                            medicalLeave.medical_leave_id,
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
                                                            Purpose
                                                        </p>

                                                        <p
                                                            className="break-words text-sm leading-5 text-gray-700"
                                                            title={medicalLeave.purpose || ""}
                                                        >
                                                            {medicalLeave.purpose || "-"}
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

            {/* Bulk medical leave modal (mounted fresh each time it opens) */}
            {showBulkModal && (
                <BulkAddModal
                    config={{
                        title: "Add Bulk Medical Leave",
                        description: "Add the same medical leave record to multiple personnel.",
                        submitLabel: "Add Medical Leave",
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
                                name: "purpose",
                                label: "Purpose",
                                type: "textarea",
                                required: true,
                                maxLength: 5000,
                                placeholder: "Enter purpose of medical leave...",
                                full: true,
                            },
                        ],
                        validate: (values) => {
                            if (!values.from_date || !values.to_date) {
                                return "Please select both From Date and To Date.";
                            }

                            if (values.to_date < values.from_date) {
                                return "To Date cannot be earlier than From Date.";
                            }

                            if (!values.purpose?.trim()) {
                                return "Medical leave purpose is required.";
                            }

                            if (values.purpose.trim().length > 5000) {
                                return "Purpose cannot exceed 5000 characters.";
                            }

                            return "";
                        },
                    }}
                    onSubmit={(payload) => addBulkMedicalLeaves(payload).unwrap()}
                    onClose={() => setShowBulkModal(false)}
                    onSaved={handleBulkSaved}
                />
            )}

            {/* Delete confirmation modal */}

            {deleteModal.open && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4">
                    <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl">
                        <h3 className="text-base font-semibold text-gray-800">
                            Delete Medical Leave Record?
                        </h3>

                        <p className="mt-2 text-sm text-gray-600">
                            Are you sure you want to delete this medical leave record? This action cannot be undone.
                        </p>

                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() =>
                                    setDeleteModal({
                                        open: false,
                                        medicalLeaveId: null,
                                    })
                                }
                                disabled={isDeletingMedicalLeave}
                                className="cursor-pointer rounded-lg border px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                onClick={handleDeleteMedicalLeave}
                                disabled={isDeletingMedicalLeave}
                                className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {isDeletingMedicalLeave ? "Deleting..." : "Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}