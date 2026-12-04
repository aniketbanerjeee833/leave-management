import { useCallback, useEffect, useRef, useState } from "react";

import { useLazyGetAllPersonnelQuery } from "@/redux/api/personnelApi";

import { getRows, getNextCursor } from "@/utils/recordHelpers";

const PAGE_SIZE = 30;

// Cursor-paginated personnel search for pickers (no URL syncing).
export default function usePersonnelSelect({ search = "", batchNo = "" } = {}) {
    const [people, setPeople] = useState([]);
    const [total, setTotal] = useState(null);
    const [hasMore, setHasMore] = useState(true);
    const [loading, setLoading] = useState(false);
    const [loadError, setLoadError] = useState("");

    const cursorRef = useRef(null);
    const hasMoreRef = useRef(true);
    const loadingRef = useRef(false);
    const requestIdRef = useRef(0);

    const [triggerPersonnel] = useLazyGetAllPersonnelQuery();

    const loadPage = useCallback(
        async ({ reset = false } = {}) => {
            if (!reset && (loadingRef.current || !hasMoreRef.current)) {
                return;
            }

            // Invalidate any previous request.
            const requestId = ++requestIdRef.current;

            loadingRef.current = true;
            setLoading(true);
            setLoadError("");

            if (reset) {
                cursorRef.current = null;
                hasMoreRef.current = true;
                setPeople([]);
                setTotal(null);
                setHasMore(true);
            }

            try {
                const params = { limit: PAGE_SIZE };

                if (search) {
                    params.search = search;
                }

                if (batchNo) {
                    params.batch_no = batchNo;
                }

                if (cursorRef.current) {
                    params.cursor = cursorRef.current;
                }

                const response = await triggerPersonnel(
                    params,
                    false
                ).unwrap();

                // Ignore outdated responses.
                if (requestId !== requestIdRef.current) return;

                const rows = getRows(response);

                setPeople((previous) => {
                    if (reset) return rows;

                    const seen = new Set(
                        previous.map((person) => person.personnel_id)
                    );

                    return [
                        ...previous,
                        ...rows.filter(
                            (person) => !seen.has(person.personnel_id)
                        ),
                    ];
                });

                const next = getNextCursor(response);

                cursorRef.current = next;
                hasMoreRef.current = Boolean(next);
                setHasMore(Boolean(next));

                const responseTotal =
                    response?.pagination?.total ??
                    response?.data?.pagination?.total;

                if (responseTotal != null) {
                    setTotal(Number(responseTotal));
                }
            } catch (error) {
                if (requestId !== requestIdRef.current) return;

                console.error("Failed to load personnel:", error);

                setLoadError(
                    error?.data?.message || "Unable to load personnel."
                );
            } finally {
                if (requestId === requestIdRef.current) {
                    loadingRef.current = false;
                    setLoading(false);
                }
            }
        },
        [search, batchNo, triggerPersonnel]
    );

    // Reload from the first page whenever the search or batch changes.
    useEffect(() => {
        loadPage({ reset: true });
    }, [loadPage]);

    const loadMore = useCallback(() => loadPage(), [loadPage]);

    const retry = useCallback(
        () => loadPage({ reset: people.length === 0 }),
        [loadPage, people.length]
    );

    return {
        people,
        total,
        hasMore,
        loading,
        loadError,
        loadMore,
        retry,
    };
}