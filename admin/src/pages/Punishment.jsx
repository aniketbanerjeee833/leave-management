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
    ShieldAlert,
    Save,
    ArrowLeft,
    RotateCcw,
    UserRound,
    FileSpreadsheet,
} from "lucide-react";

import { dashboardApi } from "@/redux/api/dashboardApi";

import { useLazyGetPersonnelByIdQuery,useGetPersonnelBatchesQuery } from "@/redux/api/personnelApi";

import {
    useAddPunishmentMutation,
    useLazyGetAllPunishmentsQuery,
    useUpdatePunishmentMutation,
    useDeletePunishmentMutation,
    useLazyExportPunishmentsExcelQuery,
} from "@/redux/api/punishmentApi";

import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";

import usePersonnelList from "@/hooks/usePersonnelList";
import usePersonRecords from "@/hooks/usePersonRecords";
import useLockBodyScroll from "@/hooks/useLockBodyScroll";

import { getRecord, formatDate } from "@/utils/recordHelpers";

const emptyPunishmentForm = {
    punishment_date: "",
    purpose: "",
};

const filterInputClass =
    "w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100";

// --------------------------------------------------
// Main page
// --------------------------------------------------

export default function Punishment() {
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
        fromParam: "punishment_from_date",
        toParam: "punishment_to_date",
        batchNo: selectedBatch,
    });

    // ---------------- Selected personnel ----------------

    const [selectedPerson, setSelectedPerson] = useState(null);

    useLockBodyScroll(Boolean(selectedPerson));

    // ---------------- Punishment form ----------------

    const [form, setForm] = useState(emptyPunishmentForm);
    const [formError, setFormError] = useState("");
    const [showForm, setShowForm] = useState(false);
    const [editingPunishmentId, setEditingPunishmentId] = useState(null);

    // ---------------- RTK Query hooks ----------------

    const [triggerPerson] = useLazyGetPersonnelByIdQuery();
    const [triggerPunishments] = useLazyGetAllPunishmentsQuery();
 const [
        exportPunishmentsExcel,
        { isFetching: isExportingExcel },
    ] = useLazyExportPunishmentsExcelQuery();
    const [addPunishment, { isLoading: isAddingPunishment }] =
        useAddPunishmentMutation();

    const [updatePunishment, { isLoading: isUpdatingPunishment }] =
        useUpdatePunishmentMutation();

    const [deletePunishment, { isLoading: isDeletingPunishment }] =
        useDeletePunishmentMutation();

   

    // ---------------- Delete confirmation ----------------

    const [deleteModal, setDeleteModal] = useState({
        open: false,
        punishmentId: null,
    });

    // ---------------- Punishment history ----------------

    const {
        records: punishmentRecords,
        loading: punishmentLoading,
        error: punishmentError,
        load: loadPersonPunishments,
        reset: resetPunishments,
    } = usePersonRecords(triggerPunishments, "punishment");

    // --------------------------------------------------
    // Open personnel management panel
    // --------------------------------------------------

    const openManagePunishment = async (person) => {
        setSelectedPerson(person);

        setShowForm(false);
        setEditingPunishmentId(null);

        setForm(emptyPunishmentForm);
        setFormError("");

        resetPunishments();

        try {
            const [personResponse] = await Promise.all([
                triggerPerson(person.personnel_id, false).unwrap(),
                loadPersonPunishments(person.personnel_id),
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
        setEditingPunishmentId(null);

        setForm(emptyPunishmentForm);
        setFormError("");

        resetPunishments();
    };

    // --------------------------------------------------
    // Add punishment form
    // --------------------------------------------------

    const openAddForm = () => {
        setEditingPunishmentId(null);
        setForm(emptyPunishmentForm);
        setFormError("");
        setShowForm(true);
    };

    // --------------------------------------------------
    // Edit punishment form
    // --------------------------------------------------

    const openEditForm = (punishment) => {
        setEditingPunishmentId(punishment.punishment_id);

        setForm({
            punishment_date: String(
                punishment.punishment_date || ""
            ).slice(0, 10),

            purpose: punishment.purpose || "",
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
    // Save punishment
    // --------------------------------------------------

    const handleSavePunishment = async (event) => {
        event.preventDefault();
        setFormError("");

        if (!form.punishment_date || !form.purpose.trim()) {
            setFormError("Please fill in all required fields.");
            return;
        }

        if (form.purpose.trim().length > 5000) {
            setFormError("Purpose cannot exceed 5000 characters.");
            return;
        }

        const payload = {
            personnel_id: selectedPerson.personnel_id,
            punishment_date: form.punishment_date,
            purpose: form.purpose.trim(),
        };

        try {
            if (editingPunishmentId) {
                await updatePunishment({
                    punishment_id: editingPunishmentId,
                    ...payload,
                }).unwrap();
            } else {
                await addPunishment(payload).unwrap();
            }

            await loadPersonPunishments(selectedPerson.personnel_id);
            if (!editingPunishmentId) {
    await loadPersonnelPage({ reset: true });
}
            dispatch(
                dashboardApi.util.invalidateTags(["Dashboard"])
            );

            setShowForm(false);
            setEditingPunishmentId(null);
            setForm(emptyPunishmentForm);

        } catch (error) {
            console.error("Failed to save punishment:", error);

            setFormError(
                error?.data?.message ||
                error?.data?.error ||
                "Unable to save punishment record."
            );
        }
    };

    // --------------------------------------------------
    // Delete punishment
    // --------------------------------------------------

    const handleConfirmDelete = async () => {
        if (!deleteModal.punishmentId || !selectedPerson) return;

        try {
            await deletePunishment(deleteModal.punishmentId).unwrap();
            await loadPersonPunishments(selectedPerson.personnel_id);
await loadPersonnelPage({ reset: true });

            dispatch(
                dashboardApi.util.invalidateTags(["Dashboard"])
            );

            setDeleteModal({ open: false, punishmentId: null });
        } catch (error) {
            console.error("Failed to delete punishment:", error);
            window.alert(
                error?.data?.message ||
                error?.data?.error ||
                "Unable to delete punishment record."
            );
        }
    };

    // --------------------------------------------------
    // Cancel form
    // --------------------------------------------------

    const cancelForm = () => {
        setShowForm(false);
        setEditingPunishmentId(null);
        setForm(emptyPunishmentForm);
        setFormError("");
    };
// --------------------------------------------------
    // Export punishment report
    // --------------------------------------------------

    const handleExportExcel = async () => {
        if (dateError) {
            window.alert(dateError);
            return;
        }

        try {
            const blob = await exportPunishmentsExcel({
                search: search.trim(),
                from_date: fromDate || "",
                to_date: toDate || "",
                batch_no: selectedBatch || undefined,
            }).unwrap();

            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = downloadUrl;
            link.download = "punishment-report.xlsx";

            document.body.appendChild(link);
            link.click();
            link.remove();

            window.setTimeout(() => {
                window.URL.revokeObjectURL(downloadUrl);
            }, 1000);
        } catch (error) {
            console.error("Punishment Excel export failed:", error);
            window.alert(
                error?.data?.message ||
                "Unable to download the punishment report. Please try again."
            );
        }
    };

    const getPersonnelImageUrl = (imagePath) => {
    if (!imagePath) return "";

    if (/^https?:\/\//i.test(imagePath)) return imagePath;

    const apiUrl ="http://localhost:4000/api/";

    const serverOrigin = apiUrl.replace(/\/api\/?$/, "");

    return `${serverOrigin}${imagePath.startsWith("/") ? "" : "/"}${imagePath}`;
};
    // --------------------------------------------------
    // Render
    // --------------------------------------------------

    return (
        <div className="flex h-full min-h-0 flex-col gap-3 overflow-hidden bg-gray-50 p-3 md:p-4">

            {/* Page heading */}

            <div className="flex shrink-0 items-center justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-xl font-bold text-gray-800">
                        Punishment Management
                    </h1>

                    <p className="mt-1 text-sm text-gray-500">
                        Manage personnel punishment records and history.
                    </p>
                </div>

               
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
            Select a person to manage their punishment records.
        </p>
    </div>

    <button
        type="button"
        onClick={handleExportExcel}
        disabled={isExportingExcel || Boolean(dateError)}
        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2
        rounded-lg bg-green-600 px-5 py-3 text-sm font-semibold text-white
        shadow-sm transition hover:bg-green-700
        disabled:cursor-not-allowed disabled:opacity-60"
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
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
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
                                        placeholder={batchesLoading ? "Loading batches..." : "All Batches"}
                                    />
                                </SelectTrigger>

                                <SelectContent
                                    position="popper"
                                    side="bottom"
                                    sideOffset={4}
                                    className="w-[var(--radix-select-trigger-width)]"
                                >
                                    <SelectItem value="all">
                                        <span className="flex w-full items-center justify-between gap-4">
                                            <span>All Batches</span>
                                            {/* <span className="whitespace-nowrap text-xs text-gray-500">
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
                                <p className="mt-1 text-[11px] text-red-500">
                                    Unable to load batches.
                                </p>
                            )}
                        </div>

                        {/* Punishment From Date */}

                        <div>
                            <label className="mb-1 block text-[11px] font-medium text-gray-700">
                                Punishment From Date
                            </label>

                            <input
                                type="date"
                                value={fromDate}
                                max={toDate || undefined}
                                onChange={(event) =>
                                    setFromDate(event.target.value)
                                }
                                className={filterInputClass}
                            />
                        </div>

                        {/* Punishment To Date */}

                        <div>
                            <label className="mb-1 block text-[11px] font-medium text-gray-700">
                                Punishment To Date
                            </label>

                            <input
                                type="date"
                                value={toDate}
                                min={fromDate || undefined}
                                onChange={(event) =>
                                    setToDate(event.target.value)
                                }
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
                                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm text-gray-600 transition hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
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
                            Showing personnel who have punishment records {rangeLabel}.
                        </p>
                    )}

                    {personnelLoadError && (
                        <p className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
                            {personnelLoadError}
                        </p>
                    )}

                </div>

                {/* Personnel list scroll area */}

               <div className="min-h-0 flex-1 overflow-x-auto overflow-y-hidden">
    <div className="flex h-full min-w-[1000px] flex-col">

        {/* Table header */}
        <div className="shrink-0 border-b bg-gray-50">
            <div className="grid grid-cols-[70px_90px_1.5fr_1fr_1fr_1.3fr_120px] px-4 py-2 text-xs font-semibold uppercase text-gray-700">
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
                        className="grid h-[48px] grid-cols-[minmax(0,70px)_minmax(0,90px)_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.3fr)_120px] items-center border-b px-4 transition-colors hover:bg-gray-50"
                        key={person.personnel_id}
                    >
                        {/* Serial number */}
                        <div
                            className="min-w-0 truncate pr-2 text-sm text-gray-600"
                            title={String(person.serial_no ?? "-")}
                        >
                            {person.serial_no ?? "-"}
                        </div>

                        {/* Batch number */}
                        <div
                            className="min-w-0 truncate pr-2 text-sm text-gray-600"
                            title={String(person.batch_no ?? "-")}
                        >
                            {person.batch_no ?? "-"}
                        </div>

                        {/* Name + punishment icon + PTS */}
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

                        {/* Home district */}
                        <div
                            className="min-w-0 truncate pr-2 text-sm text-gray-600"
                            title={person.home_district || "-"}
                        >
                            {person.home_district || "-"}
                        </div>

                        {/* Recruited unit */}
                        <div
                            className="min-w-0 truncate pr-2 text-sm text-gray-600"
                            title={person.recruited_unit || "-"}
                        >
                            {person.recruited_unit || "-"}
                        </div>

                        {/* Actions */}
                        <div className="flex justify-center">
                            <button
                                type="button"
                                onClick={() => openManagePunishment(person)}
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
                                    Personnel punishment management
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

                            {/* Personnel summary */}

                            <div className="rounded-xl border bg-gray-50 p-4">

                                <div className="flex items-start gap-3">

                                    <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border bg-red-100">
    {/* Fallback initial */}
<div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-full border bg-red-100 text-red-600">
    {selectedPerson.personnel_image ? (
        <img
            src={getPersonnelImageUrl(selectedPerson.personnel_image)}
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

                            {/* Add punishment button */}

                            {!showForm && (
                                <button
                                    type="button"
                                    onClick={openAddForm}
                                    className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-500 py-3 font-medium text-white transition hover:bg-red-600"
                                >
                                    <Plus size={18} />
                                    Add Punishment Record
                                </button>
                            )}

                            {/* Punishment form */}

                            {showForm && (
                                <form
                                    onSubmit={handleSavePunishment}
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
                                                {editingPunishmentId
                                                    ? "Edit Punishment Record"
                                                    : "New Punishment Record"}
                                            </h3>

                                            <p className="mt-1 text-xs text-gray-500">
                                                Enter punishment date and purpose.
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

                                    {/* Punishment date */}

                                    <div>
                                        <label className="mb-1.5 block text-sm font-medium text-gray-700">
                                            Punishment Date *
                                        </label>

                                        <input
                                            type="date"
                                            name="punishment_date"
                                            value={form.punishment_date}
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
                                            placeholder="Enter purpose of punishment..."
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
                                                isAddingPunishment ||
                                                isUpdatingPunishment
                                            }
                                            className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-red-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
                                        >
                                            <Save size={16} />

                                            {isAddingPunishment || isUpdatingPunishment
                                                ? "Saving..."
                                                : editingPunishmentId
                                                    ? "Update Punishment"
                                                    : "Save Punishment"}
                                        </button>

                                    </div>

                                </form>
                            )}

                            {/* Punishment history */}

                            <div>

                                <div className="mb-4 flex items-center justify-between">

                                    <div>
                                        <h3 className="font-semibold text-gray-800">
                                            Punishment History
                                        </h3>

                                        <p className="mt-1 text-xs text-gray-500">
                                            {punishmentRecords.length} punishment records
                                        </p>
                                    </div>

                                    <div className="rounded-lg bg-red-50 p-2 text-red-600">
                                        <ShieldAlert size={20} />
                                    </div>

                                </div>

                                {punishmentLoading ? (

                                    <div className="rounded-xl border py-10 text-center text-sm text-gray-500">
                                        Loading punishment history...
                                    </div>

                                ) : punishmentError ? (

                                    <div className="rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-600">
                                        {punishmentError}
                                    </div>

                                ) : punishmentRecords.length === 0 ? (

                                    <div className="rounded-xl border border-dashed py-10 text-center">

                                        <FileText
                                            size={30}
                                            className="mx-auto mb-2 text-gray-300"
                                        />

                                        <p className="text-xs text-gray-500">
                                            No punishment records found.
                                        </p>

                                    </div>

                                ) : (

                                    <div className="space-y-3">

                                        {[...punishmentRecords]
                                            .sort((a, b) =>
                                                String(b.punishment_date).localeCompare(
                                                    String(a.punishment_date)
                                                )
                                            )
                                            .map((punishment) => (

                                                <div
                                                    key={punishment.punishment_id}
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
                                                                        punishment.punishment_date
                                                                    )}
                                                                </span>
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() =>
                                                                    openEditForm(punishment)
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
                                                                        punishmentId: punishment.punishment_id,
                                                                    })
                                                                }
                                                                disabled={isDeletingPunishment}
                                                                className="cursor-pointer rounded-lg px-2 py-2 text-xs text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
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
                                                            title={punishment.purpose || ""}
                                                        >
                                                            {punishment.purpose || "-"}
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

            {/* Delete confirmation modal */}
            {deleteModal.open && (
                <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/40 p-4">
                    <div className="w-full max-w-sm rounded-xl bg-white p-5 shadow-2xl">
                        <h3 className="text-base font-semibold text-gray-800">
                            Delete punishment record?
                        </h3>

                        <p className="mt-2 text-sm text-gray-500">
                            Are you sure you want to delete this punishment record? This action cannot be undone.
                        </p>

                        <div className="mt-5 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() =>
                                    setDeleteModal({ open: false, punishmentId: null })
                                }
                                disabled={isDeletingPunishment}
                                className="cursor-pointer rounded-lg border px-4 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                onClick={handleConfirmDelete}
                                disabled={isDeletingPunishment}
                                className="cursor-pointer rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {isDeletingPunishment ? "Deleting..." : "Delete"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}