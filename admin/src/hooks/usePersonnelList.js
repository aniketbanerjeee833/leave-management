
import {
    useCallback,
    useEffect,
    useRef,
    useState,
} from "react";

import { useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";

import { useLazyGetAllPersonnelQuery } from "@/redux/api/personnelApi";

import {
    PAGE_SIZE,
    getRows,
    getNextCursor,
    getDateRangeLabel,
} from "@/utils/recordHelpers";

// URL query keys
const URL_SEARCH = "search";
const URL_FROM = "from_date";
const URL_TO = "to_date";

const readDateParam = (value) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value || "") ? value : "";

export default function usePersonnelList({
    fromParam,
    toParam,
    batchNo = "",
} = {}) {
    const [searchParams, setSearchParams] = useSearchParams();

    // ---------------- Personnel state ----------------

    const [personnel, setPersonnel] = useState([]);
    const [hasMore, setHasMore] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [loadError, setLoadError] = useState("");

    // ---------------- Pagination refs ----------------

    const cursorRef = useRef(null);
    const hasMoreRef = useRef(true);
    const loadingRef = useRef(false);
    const requestIdRef = useRef(0);

    const [triggerPersonnel] = useLazyGetAllPersonnelQuery();

    // ---------------- Filters ----------------

    const [search, setSearch] = useState(
        () => searchParams.get(URL_SEARCH) || ""
    );

    const [fromDate, setFromDate] = useState(() =>
        readDateParam(searchParams.get(URL_FROM))
    );

    const [toDate, setToDate] = useState(() =>
        readDateParam(searchParams.get(URL_TO))
    );

    // ---------------- Date validation ----------------

    let dateError = "";

    if (Boolean(fromDate) !== Boolean(toDate)) {
        dateError = "Please select both From Date and To Date.";
    } else if (fromDate && toDate && fromDate > toDate) {
        dateError = "From date cannot be later than to date.";
    }

    const rangeLabel = dateError
        ? ""
        : getDateRangeLabel(fromDate, toDate);

    const hasFilters = Boolean(
        search || fromDate || toDate || batchNo
    );

    // ---------------- URL synchronization ----------------

    useEffect(() => {
        const nextParams = new URLSearchParams(searchParams);

        const setOrDelete = (key, value) => {
            if (value) {
                nextParams.set(key, value);
            } else {
                nextParams.delete(key);
            }
        };

        setOrDelete(URL_SEARCH, search.trim());
        setOrDelete(URL_FROM, fromDate);
        setOrDelete(URL_TO, toDate);

        if (nextParams.toString() !== searchParams.toString()) {
            setSearchParams(nextParams, { replace: true });
        }
    }, [
        search,
        fromDate,
        toDate,
        searchParams,
        setSearchParams,
    ]);

    // ---------------- Personnel API pagination ----------------

    const loadPage = useCallback(
        async ({ reset = false } = {}) => {
            if (
                !reset &&
                (loadingRef.current || !hasMoreRef.current)
            ) {
                return;
            }

            // Invalidate previous requests
            const requestId = ++requestIdRef.current;

            // Validate date range
            if (dateError) {
                loadingRef.current = false;
                hasMoreRef.current = false;
                cursorRef.current = null;

                setLoadingMore(false);
                setHasMore(false);
                setLoadError("");
                setPersonnel([]);

                return;
            }

            loadingRef.current = true;
            setLoadingMore(true);
            setLoadError("");

            if (reset) {
                cursorRef.current = null;
                hasMoreRef.current = true;

                setPersonnel([]);
                setHasMore(true);
            }

            try {
                const params = {
                    limit: PAGE_SIZE,
                };

                // Search filter
                if (search.trim()) {
                    params.search = search.trim();
                }

                // Batch filter
                if (batchNo) {
                    params.batch_no = batchNo;
                }

                // Date filter
                if (
                    fromParam &&
                    toParam &&
                    fromDate &&
                    toDate
                ) {
                    params[fromParam] = fromDate;
                    params[toParam] = toDate;
                }

                // Cursor pagination
                if (cursorRef.current) {
                    params.cursor = cursorRef.current;
                }

                console.log("Personnel API params:", params);

                const response = await triggerPersonnel(
                    params,
                    false
                ).unwrap();

                // Ignore outdated responses
                if (requestId !== requestIdRef.current) {
                    return;
                }

                const rows = getRows(response);

                setPersonnel((previous) => {
                    if (reset) {
                        return rows;
                    }

                    const seen = new Set(
                        previous.map(
                            (item) => item.personnel_id
                        )
                    );

                    return [
                        ...previous,
                        ...rows.filter(
                            (item) =>
                                !seen.has(item.personnel_id)
                        ),
                    ];
                });

                const next = getNextCursor(response);

                cursorRef.current = next;
                hasMoreRef.current = Boolean(next);

                setHasMore(Boolean(next));

            } catch (error) {
                if (requestId !== requestIdRef.current) {
                    return;
                }

                console.error(
                    "Failed to load personnel:",
                    error
                );

                setLoadError(
                    error?.data?.message ||
                    "Unable to load personnel records."
                );

            } finally {
                if (requestId === requestIdRef.current) {
                    loadingRef.current = false;
                    setLoadingMore(false);
                }
            }
        },
        [
            search,
            batchNo,
            fromDate,
            toDate,
            dateError,
            fromParam,
            toParam,
            triggerPersonnel,
        ]
    );

    // ---------------- Personnel refresh listener ----------------

    const refreshVersion = useSelector(
        (state) => state.personnelRefresh.version
    );

    const skipFirstRefresh = useRef(true);

    useEffect(() => {
        if (skipFirstRefresh.current) {
            skipFirstRefresh.current = false;
            return;
        }

        loadPage({ reset: true });
    }, [refreshVersion, loadPage]);

    // ---------------- Reload when filters change ----------------

    useEffect(() => {
        setPersonnel([]);
        setHasMore(true);
        setLoadError("");

        cursorRef.current = null;
        hasMoreRef.current = true;

        loadPage({ reset: true });

        return () => {
            // Invalidate an unfinished request when filters change
            requestIdRef.current += 1;
        };
    }, [loadPage]);

    // ---------------- Clear filters ----------------

    const clearFilters = () => {
        setSearch("");
        setFromDate("");
        setToDate("");
    };

    // ---------------- Retry ----------------

    const retry = () => {
        setLoadError("");
        loadPage({
            reset: !personnel.length,
        });
    };

    return {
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
        hasMore,
        loadingMore,
        loadError,

        loadPage,
        retry,
    };
}
