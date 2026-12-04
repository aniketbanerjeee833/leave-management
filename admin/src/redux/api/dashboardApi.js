import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

export const dashboardApi = createApi({
    reducerPath: "dashboardApi",
    baseQuery: fetchBaseQuery({
        baseUrl: "http://192.168.1.45:4000/api/",
        credentials: "include",
    }),
    tagTypes: ["Dashboard"],
    endpoints: (builder) => ({
         getPersonnelDashboard: builder.query({
            query: ({ batch } = {}) => ({
                url: "admin/dashboard",
                method: "GET",
                params: batch ? { batch } : undefined,
            }),

            providesTags: ["Dashboard"],
        }),
    }),
});

export const {
    useGetPersonnelDashboardQuery,
} = dashboardApi;