export const PAGE_SIZE = 30;

// --------------------------------------------------
// API response helpers
// --------------------------------------------------

export const getRows = (response) => {
    if (Array.isArray(response)) return response;
    if (Array.isArray(response?.data)) return response.data;
    if (Array.isArray(response?.personnel)) return response.personnel;
    if (Array.isArray(response?.punishments)) return response.punishments;
    if (Array.isArray(response?.rewards)) return response.rewards;
    if (Array.isArray(response?.results)) return response.results;

    return [];
};

export const getRecord = (response) =>
    response?.data?.personnel ||
    response?.data?.punishment ||
    response?.data?.reward ||
    response?.data ||
    response?.personnel ||
    response?.punishment ||
    response?.reward ||
    response;

export const getNextCursor = (response) =>
    response?.pagination?.nextCursor ??
    response?.pagination?.next_cursor ??
    response?.nextCursor ??
    response?.next_cursor ??
    response?.data?.pagination?.nextCursor ??
    response?.data?.pagination?.next_cursor ??
    response?.data?.nextCursor ??
    response?.data?.next_cursor ??
    null;

// --------------------------------------------------
// Date helper
// --------------------------------------------------

export const formatDate = (date) => {
    if (!date) return "-";

    const parsed = new Date(`${String(date).slice(0, 10)}T00:00:00`);

    if (Number.isNaN(parsed.getTime())) return "-";

    return parsed.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });
};
export const getDateRangeLabel = (from, to) => {
    if (from && to) {
        return from === to
            ? `on ${formatDate(from)}`
            : `between ${formatDate(from)} and ${formatDate(to)}`;
    }

    if (from) return `from ${formatDate(from)} onwards`;
    if (to) return `up to ${formatDate(to)}`;

    return "";
};



// Value for <input type="date"> from a DATE returned by the API.
// Plain YYYY-MM-DD passes through; ISO timestamps are read in local time.
export const toDateInputValue = (value) => {
    if (!value) return "";

    const text = String(value);

    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;

    const parsed = new Date(text);

    if (Number.isNaN(parsed.getTime())) return text.slice(0, 10);

    const year = parsed.getFullYear();
    const month = String(parsed.getMonth() + 1).padStart(2, "0");
    const day = String(parsed.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};