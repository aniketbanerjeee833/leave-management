import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";

export const rewardApi = createApi({
    reducerPath: "rewardApi",

    baseQuery: fetchBaseQuery({
        baseUrl: "http://192.168.1.45:4000/api/",
        credentials: "include",
    }),

    tagTypes: ["Reward"],

    endpoints: (builder) => ({

        // =========================
        // REWARD APIs
        // =========================

        // Get all rewards with cursor pagination and filters
        getAllRewards: builder.query({
            query: (params = {}) => ({
                url: "admin/rewards",
                method: "GET",
                params,
            }),

            providesTags: (result) => [
                { type: "Reward", id: "LIST" },
                ...getArrayFromResponse(result, [
                    "data",
                    "rewards",
                    "results",
                ]).map((reward) => ({
                    type: "Reward",
                    id: reward.reward_id,
                })),
            ],
        }),

        // Get single reward by ID
        getRewardById: builder.query({
            query: (reward_id) => ({
                url: `admin/rewards/${reward_id}`,
                method: "GET",
            }),

            providesTags: (result, error, reward_id) => [
                { type: "Reward", id: reward_id },
            ],
        }),

        // Add reward
        addReward: builder.mutation({
            query: (body) => ({
                url: "admin/rewards",
                method: "POST",
                body,
            }),

            invalidatesTags: [
                { type: "Reward", id: "LIST" },
            ],
        }),

           addBulkRewards: builder.mutation({
    query: (body) => ({
        url: "admin/rewards/bulk",
        method: "POST",
        body,
    }),

    invalidatesTags: [
        { type: "Reward", id: "LIST" },
    ],
}),

        // Update reward
        updateReward: builder.mutation({
            query: ({ reward_id, ...body }) => ({
                url: `admin/rewards/${reward_id}`,
                method: "PUT",
                body,
            }),

            invalidatesTags: (result, error, { reward_id }) => [
                { type: "Reward", id: reward_id },
                { type: "Reward", id: "LIST" },
            ],
        }),
        deleteReward: builder.mutation({
  query: (reward_id) => ({
    url: `admin/rewards/${reward_id}`,
    method: "DELETE",
  }),
  invalidatesTags: (result, error, reward_id) => [
    { type: "Reward", id: reward_id },
    { type: "Reward", id: "LIST" },
  ],
}),
exportRewardsExcel: builder.query({
    query: (params = {}) => ({
        url: "admin/rewards/export/excel",
        method: "GET",
        params,
        responseHandler: (response) => response.blob(),
    }),
}),

    }),
});

// Safely extract arrays from different possible API response formats
function getArrayFromResponse(result, possibleKeys = []) {
    if (!result) return [];

    if (Array.isArray(result)) {
        return result;
    }

    for (const key of possibleKeys) {
        if (Array.isArray(result[key])) {
            return result[key];
        }
    }

    if (result.data && typeof result.data === "object") {
        for (const key of possibleKeys) {
            if (Array.isArray(result.data[key])) {
                return result.data[key];
            }
        }
    }

    return [];
}

// =========================
// GENERATED HOOKS
// =========================

export const {
    // Reward
    useGetAllRewardsQuery,
    useLazyGetAllRewardsQuery,
    useGetRewardByIdQuery,
    useLazyGetRewardByIdQuery,
    useAddRewardMutation,
    useAddBulkRewardsMutation,
    useUpdateRewardMutation,
      useDeleteRewardMutation,
      useLazyExportRewardsExcelQuery

} = rewardApi;