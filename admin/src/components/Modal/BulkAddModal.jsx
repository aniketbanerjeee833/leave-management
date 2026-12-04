
import { useEffect, useState } from "react";
import { Search, X, Users } from "lucide-react";

import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

import { useGetPersonnelBatchesQuery } from "@/redux/api/personnelApi";
import usePersonnelSelect from "@/hooks/usePersonnelSelect";
import useLockBodyScroll from "@/hooks/useLockBodyScroll";

const inputClass =
  "w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-100";

const buildInitialValues = (fields) =>
  fields.reduce((values, field) => {
    values[field.name] = field.initial ?? "";
    return values;
  }, {});

export default function BulkAddModal({
  config,
  onSubmit,
  onClose,
  onSaved,
}) {
  const {
    title,
    description,
    submitLabel = "Save",
    fields,
    validate,
  } = config;

  const [values, setValues] = useState(() =>
    buildInitialValues(fields)
  );

  const [formError, setFormError] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedBatch, setSelectedBatch] = useState("");

  // Manually selected personnel.
  const [selected, setSelected] = useState({});

  // Select all personnel from the database.
  const [allPersonnelSelected, setAllPersonnelSelected] =
    useState(false);

  useLockBodyScroll(true);

  // ---------------- Batches ----------------

  const {
    data: batchResponse,
    isLoading: batchesLoading,
    isError: batchesError,
  } = useGetPersonnelBatchesQuery();

  const batches = batchResponse?.data || [];

  // Debounced search.
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);

    return () => clearTimeout(timer);
  }, [search]);

  // ---------------- Personnel picker ----------------

  const {
    people,
    total,
    hasMore,
    loading,
    loadError,
    loadMore,
    retry,
  } = usePersonnelSelect({
    search: debouncedSearch,
    batchNo: selectedBatch,
  });

  const selectedList = Object.values(selected);
  const selectedCount = selectedList.length;

  // Close on Escape.
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (
        event.key === "Escape" &&
        !event.defaultPrevented &&
        !isSaving
      ) {
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () =>
      window.removeEventListener("keydown", handleKeyDown);
  }, [isSaving, onClose]);

  // Load more personnel when scrolling near bottom.
  const handleListScroll = (event) => {
    const element = event.currentTarget;

    if (
      element.scrollHeight -
        element.scrollTop -
        element.clientHeight <
      80
    ) {
      loadMore();
    }
  };

  // --------------------------------------------------
  // Selection
  // --------------------------------------------------

  const toggleAllPersonnel = (checked) => {
    setFormError("");

    setAllPersonnelSelected(checked);

    // Do not mix manual IDs with all-personnel selection.
    setSelected({});
  };

  const togglePerson = (person, checked) => {
    setFormError("");

    if (allPersonnelSelected) return;

    setSelected((previous) => {
      const next = { ...previous };

      if (checked) {
        next[person.personnel_id] = person;
      } else {
        delete next[person.personnel_id];
      }

      return next;
    });
  };

  const clearSelection = () => {
    setSelected({});
    setAllPersonnelSelected(false);
    setFormError("");
  };

  // --------------------------------------------------
  // Form
  // --------------------------------------------------

  const handleValueChange = (event) => {
    const { name, value } = event.target;

    setValues((previous) => ({
      ...previous,
      [name]: value,
    }));

    setFormError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setFormError("");

    const missingRequired = fields.some(
      (field) =>
        field.required &&
        !String(values[field.name] ?? "").trim()
    );

    if (missingRequired) {
      setFormError("Please fill in the required fields.");
      return;
    }

    const customError = validate ? validate(values) : "";

    if (customError) {
      setFormError(customError);
      return;
    }

    if (!allPersonnelSelected && selectedCount === 0) {
      setFormError("Select at least one person.");
      return;
    }

    const payload = {
      ...(allPersonnelSelected
        ? { all_personnel: true }
        : {
            personnel_ids: selectedList.map(
              (person) => person.personnel_id
            ),
          }),
    };

    fields.forEach((field) => {
      const value = values[field.name];

      payload[field.name] =
        typeof value === "string" ? value.trim() : value;
    });

    setIsSaving(true);

    try {
      const result = await onSubmit(payload);
      onSaved(result);
    } catch (error) {
      setFormError(
        error?.data?.message ||
          error?.data?.error ||
          error?.message ||
          "Unable to save records."
      );
    } finally {
      setIsSaving(false);
    }
  };

  // --------------------------------------------------
  // Field renderer
  // --------------------------------------------------

  const renderField = (field) => {
    const value = values[field.name] ?? "";

    if (field.type === "select") {
      return (
        <select
          name={field.name}
          value={value}
          onChange={handleValueChange}
          className={`rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-red-100 ${
            field.compact ? "w-24" : "w-full"
          }`}
        >
          {(field.options || []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    }

    if (field.type === "textarea") {
      return (
        <>
          <textarea
            name={field.name}
            value={value}
            onChange={handleValueChange}
            placeholder={field.placeholder}
            rows={field.rows || 4}
            maxLength={field.maxLength}
            required={field.required}
            className={`${inputClass} resize-y`}
          />

          {field.maxLength && (
            <p className="mt-1 text-right text-[11px] text-gray-400">
              {String(value).length}/{field.maxLength}
            </p>
          )}
        </>
      );
    }

    return (
      <input
        type={field.type === "date" ? "date" : "text"}
        name={field.name}
        value={value}
        onChange={handleValueChange}
        placeholder={field.placeholder}
        maxLength={field.maxLength}
        required={field.required}
        min={
          field.minField
            ? values[field.minField] || undefined
            : undefined
        }
        max={
          field.maxField
            ? values[field.maxField] || undefined
            : undefined
        }
        className={inputClass}
      />
    );
  };

  // --------------------------------------------------
  // Render
  // --------------------------------------------------

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-4">
      {/* Overlay */}
      <div
        className="absolute inset-0 bg-black/40"
        onClick={() => {
          if (!isSaving) onClose();
        }}
      />

      {/* Dialog */}
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        {/* Heading */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-800">
              {title}
            </h2>

            {description && (
              <p className="mt-1 text-xs text-gray-500">
                {description}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="cursor-pointer rounded-lg p-2 text-gray-500 hover:bg-gray-100 disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          {/* Body */}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5">
            {/* Record fields */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {fields.map((field) => (
                <div
                  key={field.name}
                  className={field.full ? "sm:col-span-2" : ""}
                >
                  <label className="mb-1.5 block text-sm font-medium text-gray-700">
                    {field.label}
                    {field.required && " *"}
                  </label>

                  {renderField(field)}
                </div>
              ))}
            </div>

            {/* Personnel picker */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="text-sm font-medium text-gray-700">
                  Select Personnel *
                </label>

                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-600">
                    <Users size={13} />

                    {allPersonnelSelected
                      ? "All personnel selected"
                      : `${selectedCount} selected`}
                  </span>

                  {(selectedCount > 0 || allPersonnelSelected) && (
                    <button
                      type="button"
                      onClick={clearSelection}
                      className="cursor-pointer text-xs text-gray-500 underline hover:text-gray-800"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Search + batch filter */}
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_200px]">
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
                      placeholder="Search personnel"
                      className="h-10 w-full rounded-lg border py-0 pl-10 pr-3 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
                    />
                  </div>
                </div>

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
                    <p className="mt-1 text-[11px] text-red-600">
                      Unable to load batch numbers.
                    </p>
                  )}
                </div>
              </div>

              {/* Select All checkbox + personnel list */}
              <div className="overflow-hidden rounded-lg border">
                <div className="flex items-center justify-between gap-3 border-b bg-gray-50 px-3 py-3">
                  <label
                    htmlFor="select-all-personnel"
                    className="flex cursor-pointer items-center gap-2 text-sm font-medium text-gray-700"
                  >
                    <Checkbox
                      id="select-all-personnel"
                      checked={allPersonnelSelected}
                      disabled={isSaving}
                      onCheckedChange={(checked) =>
                        toggleAllPersonnel(checked === true)
                      }
                      className="cursor-pointer data-[state=checked]:border-red-500 data-[state=checked]:bg-red-500 data-[state=checked]:text-white"
                    />

                    Select All Personnel
                  </label>

                  {/* <span className="text-xs text-gray-500">
                    {allPersonnelSelected
                      ? "Entire database"
                      : total != null
                        ? `${total} personnel`
                        : `${people.length} loaded`}
                  </span> */}
                </div>

                {allPersonnelSelected && (
                  <p className="border-b bg-red-50 px-3 py-2 text-xs text-red-700">
                    All personnel  are selected.
                   
                  </p>
                )}

                <div
                  onScroll={handleListScroll}
                  className="max-h-64 divide-y overflow-y-auto"
                >
                  {people.length === 0 && loadError ? (
                    <div className="px-3 py-6 text-center text-sm text-red-600">
                      {loadError}

                      <button
                        type="button"
                        onClick={retry}
                        className="ml-2 cursor-pointer underline"
                      >
                        Retry
                      </button>
                    </div>
                  ) : people.length === 0 && !loading ? (
                    <p className="px-3 py-6 text-center text-sm text-gray-500">
                      No personnel found.
                    </p>
                  ) : (
                    people.map((person) => {
                      const checked =
                        allPersonnelSelected ||
                        Boolean(selected[person.personnel_id]);

                      const checkboxId =
                        `bulk-add-${person.personnel_id}`;

                      return (
                        <label
                          key={person.personnel_id}
                          htmlFor={checkboxId}
                          className={`flex items-center gap-3 px-3 py-2.5 transition ${
                            allPersonnelSelected
                              ? "cursor-not-allowed opacity-60"
                              : "cursor-pointer hover:bg-gray-50"
                          } ${
                            checked ? "bg-red-50/60" : ""
                          }`}
                        >
                          <Checkbox
                            id={checkboxId}
                            checked={checked}
                            disabled={allPersonnelSelected}
                            onCheckedChange={(value) =>
                              togglePerson(person, value === true)
                            }
                            className="cursor-pointer data-[state=checked]:border-red-500 data-[state=checked]:bg-red-500 data-[state=checked]:text-white"
                          />

                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-gray-800">
                              {person.name || "-"}
                            </p>

                            <p className="truncate text-[11px] text-gray-400">
                              PTS: {person.pts_chest_no || "-"}
                            </p>
                          </div>

                          {person.batch_no && (
                            <span className="shrink-0 rounded-md bg-gray-100 px-2 py-0.5 text-[11px] text-gray-600">
                              Batch {person.batch_no}
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}

                  {people.length > 0 && loading && (
                    <p className="px-3 py-2 text-center text-xs text-gray-400">
                      Loading more...
                    </p>
                  )}

                  {people.length > 0 && !loading && loadError && (
                    <p className="px-3 py-2 text-center text-xs text-red-600">
                      {loadError}

                      <button
                        type="button"
                        onClick={retry}
                        className="ml-2 cursor-pointer underline"
                      >
                        Retry
                      </button>
                    </p>
                  )}

                  {people.length > 0 &&
                    !loading &&
                    !loadError &&
                    hasMore && (
                      <button
                        type="button"
                        onClick={loadMore}
                        className="w-full cursor-pointer px-3 py-2 text-center text-xs font-medium text-red-600 hover:bg-gray-50"
                      >
                        Load more
                      </button>
                    )}
                </div>
              </div>

              {/* Selected personnel chips */}
              {!allPersonnelSelected && selectedCount > 0 && (
                <div className="max-h-24 overflow-y-auto rounded-lg border bg-gray-50 p-2">
                  <div className="flex flex-wrap gap-1.5">
                    {selectedList.map((person) => (
                      <span
                        key={person.personnel_id}
                        className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-[11px] text-gray-700 ring-1 ring-gray-200"
                      >
                        {person.name}

                        <button
                          type="button"
                          onClick={() => togglePerson(person, false)}
                          aria-label={`Remove ${person.name}`}
                          className="cursor-pointer text-gray-400 hover:text-red-600"
                        >
                          <X size={12} />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {formError && (
              <p className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                {formError}
              </p>
            )}
          </div>

          {/* Footer */}
          <div className="flex shrink-0 justify-end gap-3 border-t bg-white px-5 py-4">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="cursor-pointer rounded-lg border px-4 py-2.5 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>

            <button
              type="submit"
              disabled={isSaving}
              className="cursor-pointer rounded-lg bg-red-500 px-5 py-2.5 text-sm font-medium text-white hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isSaving
                ? "Saving..."
                : allPersonnelSelected
                  ? `${submitLabel} (All)`
                  : selectedCount > 0
                    ? `${submitLabel} (${selectedCount})`
                    : submitLabel}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
