import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { useSearchParams } from "react-router-dom";
import VirtualList from "../components/common/VirtualList";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import {
    Search,
    CalendarDays,
    MapPin,
    Building2,
    X,
    Pencil,
    ChevronRight,
    UserRound,
    Save,
    ArrowLeft,
    RotateCcw,
    ShieldAlert,
    FileSpreadsheet,
    Layers,
} from "lucide-react";

import { dashboardApi } from "@/redux/api/dashboardApi";

import {
  useLazyExportPersonnelReportExcelQuery,
   
    useLazyGetPersonnelByIdQuery,
    useUpdatePersonnelMutation,
    useGetPersonnelBatchesQuery,
} from "@/redux/api/personnelApi";

import usePersonnelList from "@/hooks/usePersonnelList";
import useLockBodyScroll from "@/hooks/useLockBodyScroll";

import {
    getRecord,
  
    toDateInputValue,
} from "@/utils/recordHelpers";

// --------------------------------------------------
// Personnel edit form sections
// --------------------------------------------------

const personnelSections = [
    {
        title: "Basic Information",
        description: "Personnel identification and personal details.",
        fields: [
            { name: "training_centre", label: "Training Centre" },
            { name: "batch_no", label: "Batch No." },
            { name: "pts_chest_no", label: "PTS Chest No." },
            { name: "svspa_rc_lrc_no", label: "SVSPA RC/LRC Transgender No." },
            { name: "brass_no", label: "Brass No." },
            { name: "name", label: "Name", required: true },
            { name: "wbp_id", label: "WBP ID" },
            { name: "gender", label: "Gender" },
            { name: "date_of_birth", label: "Date of Birth", type: "date" },
            { name: "blood_group", label: "Blood Group" },
            { name: "religion", label: "Religion" },
            { name: "caste", label: "Caste" },
            { name: "marital_status", label: "Marital Status" },
            { name: "father_name", label: "Father's Name" },
            { name: "guardian_name", label: "Guardian Name" },
            { name: "father/guardian_contact_no", label: "Father / Guardian Contact No." },
            { name: "contact_no", label: "Contact No. / WhatsApp No." },
        ],
    },
    {
        title: "Address Information",
        description: "Permanent address and home police station details.",
        fields: [
            { name: "village_city", label: "Village / City" },
            { name: "post_office", label: "Post Office" },
            { name: "home_police_station", label: "Home Police Station" },
            { name: "home_district", label: "Home District" },
            { name: "pin_code", label: "PIN Code" },
            { name: "full_address", label: "Full Address", type: "textarea" },
        ],
    },
    {
        title: "Recruitment & Service Information",
        description: "Recruitment, salary and service dates.",
        fields: [
            { name: "recruited_unit", label: "Recruited District / Unit" },
            { name: "salary_drawing_unit", label: "Salary Drawing District / Unit" },
            { name: "joining_date", label: "Joining Date in Service", type: "date" },
            { name: "reporting_date", label: "Reporting Date at Training Centre", type: "date" },
        ],
    },
    {
        title: "Education & Other Information",
        description: "Educational qualifications, skills and other personal details.",
        fields: [
            { name: "education", label: "Educational Qualification", type: "textarea" },
            { name: "computer_knowledge", label: "Computer Knowledge", type: "textarea" },
            { name: "driving_licence", label: "Driving Licence (Yes / No)" },
            { name: "driving_licence_details", label: "Driving Licence Details (Type & Number)", type: "textarea" },
            { name: "exempted_category", label: "Exempted Category (Yes / No)" },
            { name: "extracurricular_activities", label: "Extra Curricular Activities", type: "textarea" },
            { name: "disease", label: "Disease If Any", type: "textarea" },
            { name: "documents_submitted", label: "Documents Submitted (Y / N)" },
            { name: "languages_known", label: "Languages Known" },
            { name: "hobby", label: "Hobby" },
            { name: "remarks", label: "Remarks / Other Points", type: "textarea" },
        ],
    },
];

// --------------------------------------------------
// Reusable form field
// --------------------------------------------------

const CONTACT_FIELDS = [
    "father/guardian_contact_no",
    "contact_no",
];

// Allow digits, plus, spaces, hyphens, commas and slashes.
// Letters and other unsupported characters are removed while typing.
const sanitizeContactNumber = (value) =>
    String(value ?? "").replace(/[^0-9+,/\s-]/g, "");

const FormField = ({ field, value, onChange }) => {
    const commonClass =
        "w-full min-w-0 border border-gray-200 rounded-lg px-3 py-2.5 text-sm outline-none transition focus:ring-2 focus:ring-red-100 focus:border-red-400";

    const isContactField = CONTACT_FIELDS.includes(field.name);

    const handleChange = (event) => {
        if (isContactField) {
            const cleanedValue = sanitizeContactNumber(event.target.value);

            onChange({
                target: {
                    name: field.name,
                    value: cleanedValue,
                },
            });
            return;
        }

        onChange(event);
    };

    return (
        <div className={field.type === "textarea" ? "sm:col-span-2" : ""}>
            <label className="mb-1.5 block text-sm font-medium text-gray-700">
                {field.label}
                {field.required && <span className="text-red-500"> *</span>}
            </label>

            {field.type === "textarea" ? (
                <textarea
                    name={field.name}
                    value={value ?? ""}
                    onChange={handleChange}
                    rows={3}
                    className={`${commonClass} resize-y`}
                />
            ) : (
                <input
                    type="text"
                    inputMode={isContactField ? "tel" : undefined}
                    name={field.name}
                    value={value ?? ""}
                    onChange={handleChange}
                    required={field.required || false}
                    placeholder={
                        isContactField
                            ? "Example: 9876543210 / 9876543211"
                            : ""
                    }
                    className={commonClass}
                />
            )}
        </div>
    );
};

// --------------------------------------------------
// Main page
// --------------------------------------------------

export default function Database() {
    const dispatch = useDispatch();

    // ---------------- Batch filter + URL state ----------------

    const [searchParams, setSearchParams] = useSearchParams();
    const [selectedBatch, setSelectedBatch] = useState(
        () => searchParams.get("batch_no") || ""
    );

    const {
        data: batchesResponse,
        isLoading: batchesLoading,
        isError: batchesError,
    } = useGetPersonnelBatchesQuery();
    const batches = Array.isArray(batchesResponse?.data)
        ? batchesResponse.data
        : Array.isArray(batchesResponse?.batches)
            ? batchesResponse.batches
            : Array.isArray(batchesResponse)
                ? batchesResponse
                : [];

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

    // ---------------- Personnel list ----------------

    const {
        search,
        setSearch,
        fromDate,
        
        toDate,
        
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

    const [showPersonnelForm, setShowPersonnelForm] = useState(false);
    const [personnelForm, setPersonnelForm] = useState({});
    const [personnelFormError, setPersonnelFormError] = useState("");
    const [selectedImage, setSelectedImage] = useState(null);
    const [imagePreview, setImagePreview] = useState("");
    const [removePersonnelImage, setRemovePersonnelImage] = useState(false);
    const imageInputRef = useRef(null);
const getPersonnelImageUrl = (imagePath) => {
  if (!imagePath) return "";
  if (/^https?:\/\//i.test(imagePath)) return imagePath;

  const apiUrl = "http://192.168.1.45:4000/api/";
  const serverOrigin = apiUrl.replace(/\/api\/?$/, "");
  return `${serverOrigin}${imagePath.startsWith("/") ? "" : "/"}${imagePath}`;
};
    // ---------------- RTK Query hooks ----------------

    const [triggerPerson] = useLazyGetPersonnelByIdQuery();

    const [updatePersonnel, { isLoading: isSavingPersonnel }] =
        useUpdatePersonnelMutation();

    const [
        exportPersonnelReportExcel,
        { isFetching: isExportingExcel },
    ] = useLazyExportPersonnelReportExcelQuery();

    // Lock background scrolling while the side panel is open.
    useLockBodyScroll(Boolean(selectedPerson));

    // --------------------------------------------------
    // Open / close personnel panel
    // --------------------------------------------------

    const openManagePersonnel = async (person) => {
        setSelectedPerson(person);

        setShowPersonnelForm(false);
        setPersonnelFormError("");
        setSelectedImage(null);
        setRemovePersonnelImage(false);
        setImagePreview("");

        try {
            const response = await triggerPerson(
                person.personnel_id,
                false
            ).unwrap();

            const fullPerson = getRecord(response);

            if (fullPerson?.personnel_id) {
                setSelectedPerson(fullPerson);
            }
        } catch (error) {
            console.error("Unable to load personnel details:", error);
        }
    };

    const closeManagePanel = () => {
        setSelectedPerson(null);
        setShowPersonnelForm(false);
        setPersonnelFormError("");
        setSelectedImage(null);
        setRemovePersonnelImage(false);
        setImagePreview("");
    };

    // --------------------------------------------------
    // Personnel edit
    // --------------------------------------------------

    const openPersonnelEditForm = () => {
        const prepared = { ...selectedPerson };

        prepared.date_of_birth = toDateInputValue(prepared.date_of_birth);
        prepared.joining_date = toDateInputValue(prepared.joining_date);
        prepared.reporting_date = toDateInputValue(prepared.reporting_date);

        // Keep both contact numbers, including separators such as "/" or ",",
        // in their original single input field.

        setPersonnelForm(prepared);
        setPersonnelFormError("");
        setSelectedImage(null);
        setRemovePersonnelImage(false);
        setImagePreview(getPersonnelImageUrl(selectedPerson.personnel_image));

        setShowPersonnelForm(true);
    };

    const handlePersonnelChange = (event) => {
        const { name, value } = event.target;

        setPersonnelForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    };

    const handlePersonnelImageChange = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

        if (!allowedTypes.includes(file.type)) {
            setPersonnelFormError("Only JPG, PNG and WEBP images are allowed.");
            event.target.value = "";
            return;
        }

        if (file.size > 10 * 1024 * 1024) {
            setPersonnelFormError("Image size cannot exceed 10 MB.");
            event.target.value = "";
            return;
        }

        setPersonnelFormError("");
        setSelectedImage(file);
        setRemovePersonnelImage(false);
        setImagePreview(URL.createObjectURL(file));
    };

    const handleRemovePersonnelImage = () => {
        setSelectedImage(null);
        setImagePreview("");
        setRemovePersonnelImage(true);

        if (imageInputRef.current) {
            imageInputRef.current.value = "";
        }
    };

    // Revoke temporary preview URLs when the selected image changes/unmounts.
    useEffect(() => {
        return () => {
            if (imagePreview?.startsWith("blob:")) {
                URL.revokeObjectURL(imagePreview);
            }
        };
    }, [imagePreview]);

    const handleSavePersonnel = async (event) => {
        event.preventDefault();
        setPersonnelFormError("");

        if (!personnelForm.name?.trim()) {
            setPersonnelFormError("Personnel name is required.");
            return;
        }

        const payload = {
            ...personnelForm,
            name: personnelForm.name.trim(),
            serial_no:
                personnelForm.serial_no === "" ||
                    personnelForm.serial_no == null
                    ? null
                    : Number(personnelForm.serial_no),
        };

        try {
            const formData = new FormData();

            Object.entries(payload).forEach(([key, value]) => {
                if (
                    [
                        "personnel_id",
                        "personnel_image",
                        "punishment_count",
                    ].includes(key)
                ) {
                    return;
                }

                // Preserve empty values so the backend can clear nullable fields.
                formData.append(key, value == null ? "" : String(value));
            });

            if (selectedImage) {
                formData.append("personnel_image", selectedImage);
            }

            formData.append(
                "remove_personnel_image",
                String(removePersonnelImage)
            );

            const response = await updatePersonnel({
                personnel_id: selectedPerson.personnel_id,
                body: formData,
            }).unwrap();

            // Fetch the updated record again.
            const refreshedResponse = await triggerPerson(
                selectedPerson.personnel_id,
                false
            ).unwrap();

            const refreshedPerson = getRecord(refreshedResponse);

            const savedPerson = refreshedPerson?.personnel_id
                ? refreshedPerson
                : {
                    ...selectedPerson,
                    ...payload,
                    ...getRecord(response),
                };

            setSelectedPerson(savedPerson);

            setPersonnelForm(savedPerson);
            setImagePreview(getPersonnelImageUrl(savedPerson.personnel_image));
            setSelectedImage(null);
            setRemovePersonnelImage(false);
            setShowPersonnelForm(false);

            // Refresh the list so the edited row shows the new values.
            await loadPersonnelPage({ reset: true });

            // Refresh dashboard statistics and district summary.
            dispatch(dashboardApi.util.invalidateTags(["Dashboard"]));
        } catch (error) {
            setPersonnelFormError(
                error?.data?.message ||
                error?.data?.error ||
                "Unable to update personnel."
            );
        }
    };

    // --------------------------------------------------
    // Export full personnel report
    // --------------------------------------------------

    const handleExportExcel = async () => {
        if (dateError) {
            window.alert(dateError);
            return;
        }

        const params = {};

        if (search.trim()) {
            params.search = search.trim();
        }

        if (fromDate && toDate) {
            params.from_date = fromDate;
            params.to_date = toDate;
        }

        if (selectedBatch) {
            params.batch_no = selectedBatch;
        }

        try {
            const blob = await exportPersonnelReportExcel(params).unwrap();

            const downloadUrl = window.URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = downloadUrl;
            link.download = "personnel-report.xlsx";

            document.body.appendChild(link);
            link.click();
            link.remove();

            window.setTimeout(() => {
                window.URL.revokeObjectURL(downloadUrl);
            }, 1000);
        } catch (error) {
            console.error("Personnel Excel export failed:", error);

            window.alert(
                error?.data?.message ||
                "Unable to download the personnel report. Please try again."
            );
        }
    };

    // --------------------------------------------------
    // Render
    // --------------------------------------------------

    return (
        <div className="flex h-full min-h-0 flex-col gap-2 overflow-y-auto bg-gray-50 p-2 sm:gap-3 sm:p-3 md:p-4 lg:overflow-hidden">

            {/* Page heading */}
            <div className="shrink-0">
                <h1 className="text-lg font-bold text-gray-800 sm:text-xl">
                    Database
                </h1>

                <p className="mt-0.5 text-xs text-gray-500 sm:mt-1 sm:text-sm">
                    View, search and edit personnel biodata records.
                </p>
            </div>

            {/* Personnel table */}
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-white shadow-sm">

                {/* Search and filters */}
                <div className="shrink-0 space-y-1.5 border-b p-2 sm:space-y-3 sm:p-3">

                    <div className="grid grid-cols-1 items-center gap-2 sm:grid-cols-2 sm:gap-4">
                        <div>
                            <h2 className="text-sm font-semibold text-gray-800 sm:text-base">
                                Personnel Records
                            </h2>

                            <p className="text-xs text-gray-500">
                                Select a person to view or edit their biodata.
                            </p>
                        </div>

                        <div className="flex shrink-0 flex-row gap-2 sm:justify-end">
                            {/* {personnel.length > 0 && (
                                <span className="rounded-lg bg-gray-100 px-3 py-1.5 text-xs font-medium text-gray-600">
                                    {personnel.length}
                                    {personnelHasMore ? "+" : ""} Records
                                </span>
                            )} */}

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

                    <div className="grid min-w-0 grid-cols-2 gap-2 sm:grid-cols-2 xl:grid-cols-[1.3fr_1fr_auto]">

                        {/* Search */}
                        <div className="col-span-2 min-w-0 xl:col-span-1">
                            <label className="mb-1 block text-[10px] font-medium text-gray-700 sm:text-[11px]">
                                Search Personnel
                            </label>

                            <div className="relative">
                                <Search
                                    size={18}
                                    className="pointer-events-none absolute left-3 top-1/2 z-10 -translate-y-1/2 text-gray-500"
                                />

                                <input
                                    type="text"
                                    value={search}
                                    onChange={(event) => setSearch(event.target.value)}
                                    placeholder="Search"
                                    className="h-10 w-full min-w-0 rounded-lg border bg-white px-3 py-2 pl-10 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                                />
                            </div>
                        </div>

                        {/* Batch Filter */}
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
                                    <SelectItem value="all">All Batches</SelectItem>

                                    {batches.map((batch) => {
                                        const batchNo =
                                            typeof batch === "object"
                                                ? batch.batch_no
                                                : batch;
                                        if (batchNo == null) return null;

                                        return (
                                            <SelectItem
                                                key={String(batchNo)}
                                                value={String(batchNo)}
                                            >
                                                {batchNo}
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

                        {/* Leave From Date */}
                        {/* <div>
                            <label className="mb-1 block text-[11px] font-medium text-gray-700">
                                Leave From Date
                            </label>

                            <input
                                type="date"
                                value={fromDate}
                                max={toDate || undefined}
                                onChange={(event) => setFromDate(event.target.value)}
                                className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                            />
                        </div>

                       
                        <div> 
                            <label className="mb-1 block text-[11px] font-medium text-gray-700">
                                Leave To Date
                            </label>

                            <input
                                type="date"
                                value={toDate}
                                min={fromDate || undefined}
                                onChange={(event) => setToDate(event.target.value)}
                                className="w-full rounded-lg border px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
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

                {/* Personnel list */}
                <div className="min-h-0 flex-1 overflow-auto">
<div className="flex h-full min-w-[850px] flex-col">

    {/* Table header */}
    <div className="shrink-0 border-b bg-gray-50">
        <div className="grid grid-cols-[60px_100px_minmax(220px,1.5fr)_110px_minmax(160px,1.2fr)_110px] px-2 py-1.5 text-[10px] font-semibold uppercase text-gray-700 sm:px-4 sm:py-2 sm:text-xs">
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
            hasMore={personnelHasMore && !personnelLoadError}
            isLoadingMore={personnelLoadingMore}
            onEndReached={loadPersonnelPage}
            endThreshold={10}
            loadingText="Loading more personnel..."
            renderItem={(person) => (
                <div
                    key={person.personnel_id}
                    className="grid h-[38px] grid-cols-[60px_100px_minmax(220px,1.5fr)_110px_minmax(160px,1.2fr)_110px] items-center border-b px-2 transition-colors hover:bg-gray-50 sm:h-[42px] sm:px-4"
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
                                    className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-red-100 text-red-700 sm:h-6 sm:w-6 sm:rounded-lg"
                                >
                                    <ShieldAlert
                                        size={13}
                                        className="sm:h-[17px] sm:w-[17px]"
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

                    {/* Manage Personnel */}
                    <div className="flex justify-center">
                        <button
                            type="button"
                            onClick={() => openManagePersonnel(person)}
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

                {/* Footer */}
                <div className="shrink-0 border-t bg-gray-50 px-3 py-1.5 text-[10px] text-gray-500 sm:px-4 sm:py-2 sm:text-[11px]">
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
                        <div className="sticky top-0 z-20 flex shrink-0 items-center justify-between border-b bg-white px-3 py-3 sm:px-5 sm:py-4">
                            <div>
                                <h2 className="text-lg font-bold text-gray-800">
                                    Manage Personnel
                                </h2>

                                <p className="mt-1 text-xs text-gray-500">
                                    Personnel biodata and profile picture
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
                            {!showPersonnelForm && (
                                <div className="rounded-xl border bg-gray-50 p-3 sm:p-4">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex min-w-0 items-center gap-3">
                                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-red-100 text-lg font-bold text-red-600">
                                                {selectedPerson.personnel_image ? (
                                                    <img
                                                        src={getPersonnelImageUrl(
                                                            selectedPerson.personnel_image
                                                        )}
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
<div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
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

                                    <button
                                        type="button"
                                        onClick={openPersonnelEditForm}
                                        className="mt-5 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-50 px-3 py-2.5 text-sm font-medium text-blue-600 transition hover:bg-blue-100"
                                    >
                                        <Pencil size={15} />
                                        Edit Personnel Details
                                    </button>
                                </div>
                            )}

                            {/* Personnel edit form */}
                            {showPersonnelForm && (
                                <form
                                    onSubmit={handleSavePersonnel}
                                    className="space-y-4 pb-4 sm:space-y-5"
                                >
                                    {/* Profile image */}
                                    <div className="flex flex-col items-center rounded-xl border bg-gray-50 p-3 sm:p-5">
                                        <div className="relative">
                                            <div className="h-28 w-28 overflow-hidden rounded-full border-4 border-white bg-red-100 shadow-md">
                                                {imagePreview ? (
                                                    <img
                                                        src={imagePreview}
                                                        alt={`${personnelForm.name || "Personnel"} profile`}
                                                        className="h-full w-full object-cover"
                                                    />
                                                ) : (
                                                    <div className="flex h-full w-full items-center justify-center text-3xl font-bold text-red-500">
                                                        <UserRound size={38} />
                                                    </div>
                                                )}
                                            </div>

                                            <button
                                                type="button"
                                                onClick={() => imageInputRef.current?.click()}
                                                className="absolute bottom-1 right-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-red-500 text-white shadow-md transition hover:bg-red-600"
                                                title="Change profile picture"
                                            >
                                                <Pencil size={16} />
                                            </button>

                                            {(imagePreview ||
                                                selectedPerson.personnel_image) &&
                                                !removePersonnelImage && (
                                                    <button
                                                        type="button"
                                                        onClick={handleRemovePersonnelImage}
                                                        className="absolute -right-1 -top-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 border-white bg-red-600 text-white shadow-md transition hover:bg-red-700"
                                                        title="Remove profile picture"
                                                    >
                                                        <X size={15} />
                                                    </button>
                                                )}

                                            <input
                                                ref={imageInputRef}
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp"
                                                onChange={handlePersonnelImageChange}
                                                className="hidden"
                                            />
                                        </div>

                                        <h4 className="mt-3 text-sm font-semibold text-gray-800">
                                            {personnelForm.name || "Personnel Profile"}
                                        </h4>

                                        <p className="mt-1 text-xs text-gray-500">
                                            Use the pencil icon to change or the X icon to
                                            remove the profile picture.
                                        </p>

                                        {removePersonnelImage && (
                                            <p className="mt-2 text-xs font-medium text-red-600">
                                                Profile picture will be removed when you save.
                                            </p>
                                        )}

                                        <p className="mt-1 text-[11px] text-gray-400">
                                            JPG, PNG or WEBP · Maximum 10 MB
                                        </p>

                                        {selectedImage && (
                                            <p className="mt-2 text-xs font-medium text-green-600">
                                                New image selected: {selectedImage.name}
                                            </p>
                                        )}
                                    </div>

                                    <div className="flex items-center justify-between">
                                        <div>
                                            <button
                                                type="button"
                                                onClick={() => setShowPersonnelForm(false)}
                                                className="mb-2 inline-flex cursor-pointer items-center gap-1 text-xs text-gray-500 hover:text-gray-800"
                                            >
                                                <ArrowLeft size={14} />
                                                Back to personnel
                                            </button>

                                            <h3 className="text-lg font-semibold text-gray-800">
                                                Edit Personnel Details
                                            </h3>

                                            <p className="mt-1 text-xs text-gray-500">
                                                Update all biodata information.
                                            </p>
                                        </div>

                                        <div className="rounded-lg bg-blue-50 p-2 text-blue-600">
                                            <UserRound size={20} />
                                        </div>
                                    </div>

                                    {personnelSections.map((section, index) => (
                                        <div
                                            key={section.title}
                                            className="space-y-3 rounded-xl border p-3 sm:space-y-4 sm:p-4"
                                        >
                                            <div>
                                                <h4 className="text-sm font-semibold text-gray-800">
                                                    {index + 1}. {section.title}
                                                </h4>

                                                <p className="mt-1 text-xs text-gray-400">
                                                    {section.description}
                                                </p>
                                            </div>

                                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                                                {section.fields.map((field) => (
                                                    <FormField
                                                        key={field.name}
                                                        field={field}
                                                        value={personnelForm[field.name]}
                                                        onChange={handlePersonnelChange}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    ))}

                                    {personnelFormError && (
                                        <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                                            {personnelFormError}
                                        </p>
                                    )}

                                    <div className="sticky bottom-0 flex flex-col-reverse gap-2 border-t bg-white py-3 sm:flex-row sm:justify-end sm:gap-3 sm:py-4">
                                        <button
                                            type="button"
                                            onClick={() => setShowPersonnelForm(false)}
                                            className="cursor-pointer rounded-lg border px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-50"
                                        >
                                            Cancel
                                        </button>

                                        <button
                                            type="submit"
                                            disabled={isSavingPersonnel}
                                            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-red-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-600 disabled:opacity-60"
                                        >
                                            <Save size={16} />
                                            {isSavingPersonnel ? "Saving..." : "Save Personnel"}
                                        </button>
                                    </div>
                                </form>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}