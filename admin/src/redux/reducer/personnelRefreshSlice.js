import { createSlice } from "@reduxjs/toolkit";

const personnelRefreshSlice = createSlice({
    name: "personnelRefresh",
    initialState: { version: 0 },
    reducers: {
        bumpPersonnelRefresh: (state) => {
            state.version += 1;
        },
    },
});

export const { bumpPersonnelRefresh } = personnelRefreshSlice.actions;
export default personnelRefreshSlice.reducer;