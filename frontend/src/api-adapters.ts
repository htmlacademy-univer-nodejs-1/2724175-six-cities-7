import { resolveAssetUrl } from './api';
import { CityLocation } from './const';
import type { CityName, Comment, Location, NewOffer, Offer, OfferPreview, Type, User } from './types/types';

export type ApiUser = Pick<User, 'name' | 'email'> & {
  id: string;
  avatarPath: string;
  type: 'обычный' | 'pro';
};

export type ApiOfferPreview = Pick<OfferPreview, 'id' | 'title' | 'price' | 'rating' | 'isFavorite' | 'isPremium' | 'location' | 'previewImage'> & {
  city: CityName;
  housingType: Type;
};

export type ApiOffer = ApiOfferPreview & {
  description: string;
  images: string[];
  roomsCount: number;
  guestsCount: number;
  amenities: string[];
  author: ApiUser;
};

export type ApiComment = {
  id: string;
  text: string;
  postDate: string;
  rating: number;
  author: ApiUser;
};

const toUser = ({ name, email, avatarPath, type }: ApiUser): User => ({
  name,
  email,
  avatarUrl: resolveAssetUrl(avatarPath),
  isPro: type === 'pro',
});

export const toPreview = ({
  city, housingType, previewImage, id, title, price, rating, isFavorite, isPremium, location
}: ApiOfferPreview): OfferPreview => ({
  id,
  title,
  price,
  rating,
  isFavorite,
  isPremium,
  location,
  city: { name: city, location: CityLocation[city] },
  type: housingType,
  previewImage: resolveAssetUrl(previewImage),
});

export const toOffer = (offer: ApiOffer): Offer => ({
  ...toPreview(offer),
  description: offer.description,
  images: offer.images.map(resolveAssetUrl),
  bedrooms: offer.roomsCount,
  maxAdults: offer.guestsCount,
  goods: offer.amenities,
  host: toUser(offer.author),
});

export const toComment = ({ id, text, postDate, rating, author }: ApiComment): Comment => ({
  id,
  comment: text,
  date: postDate,
  rating,
  user: toUser(author),
});

type ApiOfferBody = {
  title: string;
  description: string;
  price: number;
  city: CityName;
  location: Location;
  previewImage: string;
  images: string[];
  isPremium: boolean;
  housingType: Type;
  roomsCount: number;
  guestsCount: number;
  amenities: string[];
};

export const toOfferBody = (offer: NewOffer): ApiOfferBody => ({
  title: offer.title,
  description: offer.description,
  price: offer.price,
  city: offer.city.name,
  location: offer.location,
  previewImage: offer.previewImage,
  images: offer.images,
  isPremium: offer.isPremium,
  housingType: offer.type,
  roomsCount: offer.bedrooms,
  guestsCount: offer.maxAdults,
  amenities: offer.goods,
});
