import { createSlice } from '@reduxjs/toolkit';

import type { SiteData } from '../../types/state';
import { StoreSlice, SubmitStatus } from '../../const';
import { deleteOffer, editOffer, fetchOffers, fetchOffer, fetchPremiumOffers, fetchComments, logoutUser, postComment, postFavorite, fetchFavoriteOffers, postOffer } from '../action';

const initialState: SiteData = {
  offers: [],
  isOffersLoading: false,
  offer: null,
  isOfferLoading: false,
  favoriteOffers: [],
  isFavoriteOffersLoading: false,
  premiumOffers: [],
  comments: [],
  commentStatus: SubmitStatus.Still,
};

export const siteData = createSlice({
  name: StoreSlice.SiteData,
  initialState,
  reducers: {},
  extraReducers(builder) {
    builder
      .addCase(fetchOffers.pending, (state) => {
        state.isOffersLoading = true;
      })
      .addCase(fetchOffers.fulfilled, (state, action) => {
        state.offers = action.payload;
        state.isOffersLoading = false;
      })
      .addCase(fetchOffers.rejected, (state) => {
        state.isOffersLoading = false;
      })
      .addCase(fetchFavoriteOffers.pending, (state) => {
        state.isFavoriteOffersLoading = true;
      })
      .addCase(fetchFavoriteOffers.fulfilled, (state, action) => {
        state.favoriteOffers = action.payload;
        state.isFavoriteOffersLoading = false;
      })
      .addCase(fetchFavoriteOffers.rejected, (state) => {
        state.isFavoriteOffersLoading = false;
      })
      .addCase(fetchOffer.pending, (state, { meta }) => {
        if (state.offer?.id !== meta.arg) {
          state.offer = null;
        }
        state.isOfferLoading = !state.offer;
      })
      .addCase(fetchOffer.fulfilled, (state, action) => {
        state.offer = action.payload;
        state.isOfferLoading = false;
      })
      .addCase(fetchOffer.rejected, (state) => {
        state.isOfferLoading = false;
      })
      .addCase(fetchPremiumOffers.fulfilled, (state, action) => {
        state.premiumOffers = action.payload;
      })
      .addCase(fetchComments.pending, (state) => {
        state.comments = [];
        state.commentStatus = SubmitStatus.Still;
      })
      .addCase(fetchComments.fulfilled, (state, action) => {
        state.comments = action.payload;
      })
      .addCase(postComment.pending, (state) => {
        state.commentStatus = SubmitStatus.Pending;
      })
      .addCase(postComment.fulfilled, (state, action) => {
        if (state.offer?.id === action.meta.arg.id) {
          state.comments.unshift(action.payload);
          state.commentStatus = SubmitStatus.Fullfilled;
        }
      })
      .addCase(postComment.rejected, (state) => {
        state.commentStatus = SubmitStatus.Rejected;
      })
      .addCase(postFavorite.fulfilled, (state, action) => {
        const updatedOffer = action.payload;
        state.offers = state.offers.map((offer) => offer.id === updatedOffer.id ? updatedOffer : offer);

        if (state.offer && state.offer.id === updatedOffer.id) {
          state.offer = updatedOffer;
        }

        state.premiumOffers = state.premiumOffers.map((offer) => offer.id === updatedOffer.id ? updatedOffer : offer);
        state.favoriteOffers = state.favoriteOffers.filter((offer) => offer.id !== updatedOffer.id);
        if (updatedOffer.isFavorite) {
          state.favoriteOffers.unshift(updatedOffer);
        }
      })
      .addCase(postOffer.fulfilled, (state, { payload }) => {
        state.offers.unshift(payload);
        state.offer = payload;
      })
      .addCase(editOffer.fulfilled, (state, { payload }) => {
        state.offers = state.offers.map((offer) => offer.id === payload.id ? payload : offer);
        state.favoriteOffers = state.favoriteOffers.map((offer) => offer.id === payload.id ? payload : offer);
        state.offer = payload;
      })
      .addCase(deleteOffer.fulfilled, (state, { payload }) => {
        state.offers = state.offers.filter((offer) => offer.id !== payload);
        state.favoriteOffers = state.favoriteOffers.filter((offer) => offer.id !== payload);
        state.premiumOffers = state.premiumOffers.filter((offer) => offer.id !== payload);
        if (state.offer?.id === payload) {
          state.offer = null;
        }
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.favoriteOffers = [];
        state.offers.forEach((offer) => { offer.isFavorite = false; });
        state.premiumOffers.forEach((offer) => { offer.isFavorite = false; });
        if (state.offer) {
          state.offer.isFavorite = false;
        }
      });
  }
});
