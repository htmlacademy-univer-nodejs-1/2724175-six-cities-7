import { isURL } from 'class-validator';

const urlOptions = { protocols: ['http', 'https'], 'require_protocol': true, 'require_tld': false };
const uploadedImage = /^\/upload\/[\w-]{21}\.(?:jpg|png)$/;
const avatarUrl = /^https?:\/\/[^/?#]+\/[^?#]*\.(?:jpg|png)(?:[?#].*)?$/i;

export function isOfferImage(value: unknown): boolean {
  return typeof value === 'string' && (
    uploadedImage.test(value) || (/^https?:\/\//i.test(value) && isURL(value, urlOptions))
  );
}

export function isAvatarReference(value: string): boolean {
  return uploadedImage.test(value) || (avatarUrl.test(value) && isURL(value, urlOptions));
}
