import type { History } from 'history';
import type { AxiosInstance, AxiosError } from 'axios';
import { createAsyncThunk } from '@reduxjs/toolkit';

import { toComment, toOffer, toOfferBody, toPreview } from '../api-adapters';
import type { ApiComment, ApiOffer, ApiOfferPreview, ApiUser } from '../api-adapters';
import type { UserAuth, Offer, OfferPreview, Comment, CommentAuth, FavoriteAuth, UserRegister, NewOffer } from '../types/types';
import { ApiRoute, AppRoute, HttpCode } from '../const';
import { Token } from '../utils';

type ThunkConfig = { extra: { api: AxiosInstance; history: History } };
const offerPath = (id: string) => `${ApiRoute.Offers}/${id}`;
const commentsPath = (id: string) => `${offerPath(id)}/comments`;

export const fetchOffers = createAsyncThunk<OfferPreview[], undefined, ThunkConfig>(
  'offers/fetch', async (_, { extra: { api } }) => {
    const { data } = await api.get<ApiOfferPreview[]>(ApiRoute.Offers);
    return data.map(toPreview);
  });

export const fetchFavoriteOffers = createAsyncThunk<OfferPreview[], undefined, ThunkConfig>(
  'offers/fetch-favorite', async (_, { extra: { api } }) => {
    if (!Token.get()) {
      return [];
    }
    const { data } = await api.get<ApiOfferPreview[]>(ApiRoute.Favorite);
    return data.map(toPreview);
  });

export const fetchOffer = createAsyncThunk<Offer, string, ThunkConfig>(
  'offer/fetch', async (id, { extra: { api, history } }) => {
    try {
      const { data } = await api.get<ApiOffer>(offerPath(id));
      return toOffer(data);
    } catch (error) {
      if ((error as AxiosError).response?.status === HttpCode.NotFound) {
        history.push(AppRoute.NotFound);
      }
      throw error;
    }
  });

export const postOffer = createAsyncThunk<Offer, NewOffer, ThunkConfig>(
  'offer/post-offer', async (offer, { extra: { api } }) => {
    const { data } = await api.post<ApiOffer>(ApiRoute.Offers, toOfferBody(offer));
    return toOffer(data);
  });

export const editOffer = createAsyncThunk<Offer, Offer, ThunkConfig>(
  'offer/edit-offer', async (offer, { extra: { api } }) => {
    const { data } = await api.patch<ApiOffer>(offerPath(offer.id), toOfferBody(offer));
    return toOffer(data);
  });

export const deleteOffer = createAsyncThunk<string, string, ThunkConfig>(
  'offer/delete-offer', async (id, { extra: { api, history } }) => {
    await api.delete(offerPath(id));
    history.push(AppRoute.Root);
    return id;
  });

export const fetchPremiumOffers = createAsyncThunk<OfferPreview[], string, ThunkConfig>(
  'offers/fetch-premium', async (city, { extra: { api } }) => {
    const { data } = await api.get<ApiOfferPreview[]>(`${ApiRoute.Offers}/cities/${encodeURIComponent(city)}/premium`);
    return data.map(toPreview);
  });

export const fetchComments = createAsyncThunk<Comment[], string, ThunkConfig>(
  'offer/fetch-comments', async (id, { extra: { api } }) => {
    const { data } = await api.get<ApiComment[]>(commentsPath(id));
    return data.map(toComment);
  });

async function signIn(api: AxiosInstance, credentials: UserAuth): Promise<string> {
  const { data } = await api.post<{ token: string }>(ApiRoute.Login, credentials);
  return data.token;
}

export const fetchUserStatus = createAsyncThunk<string | null, undefined, ThunkConfig>(
  'user/fetch-status', async (_, { extra: { api } }) => {
    if (!Token.get()) {
      return null;
    }
    try {
      const { data } = await api.get<ApiUser>(ApiRoute.Profile);
      return data.email;
    } catch (error) {
      if ((error as AxiosError).response?.status === HttpCode.NoAuth) {
        Token.drop();
      }
      throw error;
    }
  });

export const loginUser = createAsyncThunk<string, UserAuth, ThunkConfig>(
  'user/login', async (credentials, { dispatch, extra: { api } }) => {
    const token = await signIn(api, credentials);
    const { data } = await api.get<ApiUser>(ApiRoute.Profile, { headers: { Authorization: `Bearer ${token}` } });
    Token.save(token);
    void dispatch(fetchOffers());
    void dispatch(fetchFavoriteOffers());
    return data.email;
  });

export const logoutUser = createAsyncThunk<void, undefined, ThunkConfig>(
  'user/logout', () => { Token.drop(); });

export const registerUser = createAsyncThunk<void, UserRegister, ThunkConfig>(
  'user/register', async ({ email, password, name, avatar, isPro }, { extra: { api, history } }) => {
    await api.post(ApiRoute.Register, { email, password, name, type: isPro ? 'pro' : 'обычный' });
    if (avatar?.size) {
      try {
        const token = await signIn(api, { email, password });
        const payload = new FormData();
        payload.append('avatar', avatar);
        await api.post(ApiRoute.Avatar, payload, { headers: { Authorization: `Bearer ${token}` } });
      } finally {
        // Регистрация уже завершилась, даже если отдельно не загрузился аватар.
        history.push(AppRoute.Login);
      }
      return;
    }
    history.push(AppRoute.Login);
  });

export const postComment = createAsyncThunk<Comment, CommentAuth, ThunkConfig>(
  'offer/post-comment', async ({ id, comment, rating }, { dispatch, extra: { api } }) => {
    const { data } = await api.post<ApiComment>(commentsPath(id), { text: comment, rating });
    void dispatch(fetchOffer(id));
    return toComment(data);
  });

export const postFavorite = createAsyncThunk<Offer, FavoriteAuth, ThunkConfig>(
  'offer/post-favorite', async ({ id, status }, { extra: { api, history } }) => {
    if (!Token.get()) {
      history.push(AppRoute.Login);
      throw new Error('Требуется авторизация.');
    }
    try {
      const path = `${ApiRoute.Favorite}/${id}`;
      const { data } = status ? await api.post<ApiOffer>(path) : await api.delete<ApiOffer>(path);
      return toOffer(data);
    } catch (error) {
      if ((error as AxiosError).response?.status === HttpCode.NoAuth) {
        history.push(AppRoute.Login);
      }
      throw error;
    }
  });
